/**
 * Mesin rekonsiliasi versi TypeScript.
 * Dipakai otomatis bila modul Rust/WASM belum dibuild. Perilakunya dijaga identik
 * dengan inti Rust lewat tes paritas (fixtures/parity.json).
 */
import type {
  Engine, Issue, Photo, PreparedPhotos, PreparedVouchers, RawPhoto, RawVoucher,
  ReconInput, ReconOutput, Row, Status, Voucher,
} from "./types";

export const GROUPS = ["A", "B", "C", "D"] as const;
const fmt = (n: number) => Number(n).toLocaleString("id-ID");

/** 7 angka dari depan; spasi dan NBSP diabaikan. "4033996(1)" → "4033996". */
function vkeyV4(raw: string): string | null {
  let d = "";
  for (const c of raw.trim()) {
    if (c >= "0" && c <= "9") {
      d += c;
      if (d.length === 7) return d;
    } else if (c !== " " && c !== " ") break;
  }
  return null;
}

/**
 * Cadangan untuk nama yang ditolak v4 (tidak diawali angka): ambil satu-satunya deretan TEPAT 7 angka di mana pun dalam nama
 * (mis. IMG_4033996.jpg, No 4033996 (2), '4033996). Deretan lebih panjang/pendek diabaikan (mis. 20261207). Bila ada dua nomor
 * berbeda, dianggap tidak terbaca agar tidak salah cocok.
 */
function vkeyLoose(s: string): string | null {
  let found: string | null = null;
  for (let i = 0; i < s.length;) {
    if (s[i] >= "0" && s[i] <= "9") {
      let j = i;
      while (j < s.length && s[j] >= "0" && s[j] <= "9") j++;
      if (j - i === 7) { const r = s.slice(i, j); if (found !== null && found !== r) return null; found = r; }
      i = j;
    } else i++;
  }
  return found;
}

/** Nomor voucher dari laporan WMS (diekspor mesin, formatnya konsisten): tetap ketat seperti v4. */
export function vkey(n: unknown): string | null {
  return vkeyV4(String(n == null ? "" : n));
}

/** Nomor voucher dari NAMA FOTO (dibuat manusia/kamera, sering berantakan): v4 dulu, lalu pembaca toleran. */
export function photoKey(n: unknown): string | null {
  const s = String(n == null ? "" : n);
  return vkeyV4(s) ?? vkeyLoose(s);
}

export type DateOrder = "mdy" | "dmy";
/** none: tak ada tanggal bergaris miring; clear: urutan terbukti dari data; ambiguous: semua ≤ 12 (ditebak); mixed: bukti saling bertentangan. */
export type OrderState = "none" | "clear" | "ambiguous" | "mixed";

const RE_ISO = /(?:^|[^0-9])(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/;
const RE_SLASH = /(\d+)\D(\d+)\D(\d{4})(?:\D+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp][Mm])?)?/;
/** Bulan berbentuk nama (Indonesia/Inggris): "7 Des 2026 08:05", "07-Okt-2026", "Rabu, 7 Desember 2026 8.05 PM". */
const RE_TEXT = /(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})(?:[^0-9]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp][Mm])?)?/;
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const RE_SERIAL = /^\d+(\.\d+)?$/;

interface Parts { y: number; m: number; d: number; hh: number; mi: number; ss: number }

/** Nomor seri Excel (hari sejak 1899-12-30) → tanggal-jam. Aljabar bilangan bulat, tanpa Date (bebas zona waktu). */
function fromSerial(v: number): Parts {
  const days = Math.floor(v);
  let secs = Math.round((v - days) * 86400);
  let z = days - 25569 + 719468;           // hari sejak 1970-01-01, digeser ke 0000-03-01
  if (secs >= 86400) { secs -= 86400; z += 1; }
  const era = Math.floor(z / 146097), doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d, hh: Math.floor(secs / 3600), mi: Math.floor((secs % 3600) / 60), ss: secs % 60 };
}

function parseTime(t: unknown, order: DateOrder): Parts | null {
  const s = String(t == null ? "" : t).trim();
  if (!s) return null;
  let p: Parts | null = null;
  if (RE_SERIAL.test(s)) {
    const v = parseFloat(s);
    if (v >= 20000 && v < 80000) p = fromSerial(v);
  } else {
    const iso = RE_ISO.exec(s);
    if (iso) p = { y: +iso[1], m: +iso[2], d: +iso[3], hh: +(iso[4] ?? 0), mi: +(iso[5] ?? 0), ss: +(iso[6] ?? 0) };
    else {
      const tx = RE_TEXT.exec(s);
      const m = tx ?? RE_SLASH.exec(s);
      if (m) {
        let hh = +(m[4] ?? 0);
        const ap = m[7]?.toLowerCase();
        if (ap) { if (hh < 1 || hh > 12) return null; if (ap === "pm" && hh < 12) hh += 12; if (ap === "am" && hh === 12) hh = 0; }
        if (tx) {
          const mon = MONTHS[tx[2].slice(0, 3).toLowerCase()];
          if (!mon) return null;
          p = { y: +tx[3], m: mon, d: +tx[1], hh, mi: +(tx[5] ?? 0), ss: +(tx[6] ?? 0) };
        } else {
          const a = +m[1], b = +m[2];
          p = { y: +m[3], m: order === "mdy" ? a : b, d: order === "mdy" ? b : a, hh, mi: +(m[5] ?? 0), ss: +(m[6] ?? 0) };
        }
      }
    }
  }
  if (!p || p.m < 1 || p.m > 12 || p.d < 1 || p.d > 31 || p.hh > 23 || p.mi > 59 || p.ss > 59) return null;
  return p;
}

/**
 * Kunci urut waktu foto (tahun, bulan, hari, jam, menit, detik); 0 bila tak terbaca.
 * Mengenali: ISO (2026-12-07 15:00), tanggal bergaris miring (bulan/hari atau hari/bulan, lihat `order`),
 * AM/PM, detik, dan nomor seri Excel.
 */
export function vtk(t: unknown, order: DateOrder = "mdy"): number {
  const p = parseTime(t, order);
  return p ? ((p.y * 100 + p.m) * 100 + p.d) * 1_000_000 + p.hh * 10_000 + p.mi * 100 + p.ss : 0;
}

/** Simpulkan urutan tanggal bergaris miring dari seluruh data: angka pertama > 12 berarti hari-dulu, angka kedua > 12 berarti bulan-dulu. */
export function inferDateOrder(times: Iterable<unknown>): { order: DateOrder; state: OrderState } {
  let seen = 0, dayFirst = 0, monthFirst = 0;
  for (const t of times) {
    const s = String(t == null ? "" : t).trim();
    if (!s || RE_SERIAL.test(s) || RE_ISO.test(s)) continue;
    const m = RE_SLASH.exec(s);
    if (!m) continue;
    seen++;
    const a = +m[1], b = +m[2];
    if (a > 12 && b <= 12) dayFirst++;
    else if (b > 12 && a <= 12) monthFirst++;
  }
  if (!seen) return { order: "mdy", state: "none" };
  if (dayFirst && monthFirst) return { order: "mdy", state: "mixed" };
  if (dayFirst) return { order: "dmy", state: "clear" };
  if (monthFirst) return { order: "mdy", state: "clear" };
  return { order: "mdy", state: "ambiguous" };
}

/** Bersihkan titik/koma/spasi lalu baca bilangan bulat. */
export function vpc(x: unknown): number | null {
  if (typeof x === "number") return Math.round(x);
  if (x == null) return null;
  const s = String(x).replace(/[.,\s]/g, "");
  return /^\d+$/.test(s) ? +s : null;
}

function prepareVouchers(raw: RawVoucher[]): PreparedVouchers {
  const vouchers: Voucher[] = [];
  for (const r of raw) {
    const k = vkey(r.no);
    if (!k) continue;
    vouchers.push({
      k, tgl: r.tgl, sh: r.sh, gr: r.gr, item: r.item, mc: r.mc, lo: r.lo, pic: r.pic,
      qty: vpc(r.qty) || 0,
    });
  }
  return { vouchers, skipped: raw.length - vouchers.length };
}

function preparePhotos(raw: RawPhoto[]): PreparedPhotos {
  const photos: Photo[] = [];
  for (const r of raw) {
    const n = String(r.n == null ? "" : r.n);
    if (n.trim() === "") continue;
    photos.push({ n, c: vpc(r.c), t: r.t == null ? "" : String(r.t) });
  }
  return { photos, no_count: photos.filter((p) => p.c == null).length };
}

interface Cand { n: string; c: number | null; t: string; tk: number }

function reconcile({ vouchers, photos, mode, date_order }: ReconInput): ReconOutput {
  const bad: string[] = [];
  const inferred = date_order === "mdy" || date_order === "dmy"
    ? { order: date_order as DateOrder, state: "clear" as OrderState }
    : inferDateOrder(photos.map((p) => p.t));
  const order = inferred.order;
  const fm = new Map<string, Cand[]>();
  for (const r of photos) {
    const k = photoKey(r.n);
    if (!k) { bad.push(r.n); continue; }
    let a = fm.get(k);
    if (!a) fm.set(k, (a = []));
    a.push({ n: r.n, c: r.c, t: r.t, tk: vtk(r.t, order) });
  }

  const pick = (a: Cand[]): Cand | null => {
    // "newest": foto paling baru menang, walau count-nya gagal terbaca (status OCR gagal), bukan diam-diam memakai foto lama.
    if (mode === "newest") return a.length ? a.reduce((p, x) => (x.tk >= p.tk ? x : p)) : null;
    const w = a.filter((x) => x.c != null);
    if (!w.length) return null;
    return mode === "max"
      ? w.reduce((p, x) => ((x.c as number) > (p.c as number) ? x : p))
      : w.reduce((p, x) => (x.tk >= p.tk ? x : p));
  };
  const dupText = (a: Cand[]) =>
    a.length > 1 ? a.map((x) => (x.c == null ? "gagal" : x.c)).join(" / ") : "";

  const vset = new Set(vouchers.map((v) => v.k));
  let lo = 1e9, hi = 0;
  for (const v of vouchers) { lo = Math.min(lo, +v.k); hi = Math.max(hi, +v.k); }

  const rows: Row[] = vouchers.map((v) => {
    const a = fm.get(v.k) ?? [];
    const p = a.length ? pick(a) : null;
    const cnt = p ? p.c : null;
    const d = p && p.c != null ? p.c - v.qty : null;
    const st: Status = !a.length ? "no" : !p || p.c == null ? "ocr" : (d as number) > 0 ? "cl" : (d as number) < 0 ? "wl" : "ok";
    return {
      no: v.k, tgl: v.tgl, sh: v.sh, gr: v.gr, item: v.item, mc: v.mc, lo: v.lo, pic: v.pic,
      qty: v.qty, n: a.length, cnt, ft: p ? p.t : a[0] ? a[0].t : "",
      fn: a.map((x) => x.n).join(", "), dup: dupText(a), d, st,
    };
  });

  const orphans: Row[] = [];
  let out = 0;
  fm.forEach((a, k) => {
    if (vset.has(k)) return;
    if (+k < lo || +k > hi) { out++; return; }
    const p = pick(a);
    orphans.push({
      no: k, tgl: "", sh: "", gr: "", item: "", mc: "", lo: "", pic: "", qty: null,
      n: a.length, cnt: p ? p.c : null, ft: a[0].t, fn: a.map((x) => x.n).join(", "),
      dup: dupText(a), d: null, st: "or",
    });
  });

  const all = rows.concat(orphans).sort((a, b) => (a.no < b.no ? -1 : a.no > b.no ? 1 : 0));
  const issues = checks(vouchers, all, bad, out);
  issues.push(...timeIssues(fm, vset, mode, order, inferred.state));
  return { rows: all, bad, out_of_range: out, issues };
}

/** Peringatan jujur bila pilihan "foto terakhir" bergantung pada tebakan atau urutan baris. */
function timeIssues(fm: Map<string, Cand[]>, vset: Set<string>, mode: string, order: DateOrder, state: OrderState): Issue[] {
  const a: Issue[] = [];
  if (state === "mixed") a.push({ lv: "warn", t: "Format tanggal foto tidak konsisten", d: "Ada tanggal yang jelas berformat hari/bulan dan ada yang jelas bulan/hari. Pemilihan foto terakhir bisa keliru.", fx: "Samakan format kolom Tanggal Foto di rekap, lalu impor ulang." });
  if (mode === "max") return a;
  const other: DateOrder = order === "mdy" ? "dmy" : "mdy";
  let unreadable = 0, dependent = 0;
  fm.forEach((cands, k) => {
    if (!vset.has(k)) return;
    const w = mode === "newest" ? cands : cands.filter((x) => x.c != null);
    if (w.length < 2) return;
    if (w.some((x) => x.tk === 0)) { unreadable++; return; }
    if (state !== "ambiguous") return;
    const last = (o: DateOrder) => w.reduce((p, x) => (vtk(x.t, o) >= vtk(p.t, o) ? x : p));
    if (last(order) !== last(other)) dependent++;
  });
  if (unreadable) a.push({ lv: "warn", t: `${unreadable} voucher berfoto ganda tanpa waktu foto yang terbaca`, d: "Foto terakhir dipilih berdasarkan urutan baris, bukan waktu foto.", fx: "Pastikan kolom Tanggal Foto terisi dengan tanggal dan jam yang valid." });
  if (dependent) a.push({ lv: "warn", t: `${dependent} voucher berfoto ganda bergantung pada format tanggal`, d: "Tanggal seperti 07/12/2026 bisa dibaca hari/bulan atau bulan/hari. Saat ini dibaca bulan/hari/tahun.", fx: "Gunakan format tahun-bulan-hari (2026-12-07 15:00) di kolom Tanggal Foto agar pasti." });
  return a;
}

function checks(V: Voucher[], R: Row[], bad: string[], out: number): Issue[] {
  const a: Issue[] = [];
  const noG = V.filter((v) => !(GROUPS as readonly string[]).includes(v.gr)).length;
  if (noG) a.push({ lv: "warn", t: `${noG} voucher tanpa Grup A–D yang valid`, d: "Voucher ini tidak terlihat oleh Team Shift karena grupnya kosong atau tidak dikenali.", fx: "Periksa kolom Group di laporan WMS (A, B, C, atau D) lalu impor ulang." });
  const noD = V.filter((v) => !v.tgl).length;
  if (noD) a.push({ lv: "warn", t: `${noD} voucher tanpa tanggal`, d: "Filter tanggal dan pengelompokan per shift tidak akurat untuk voucher ini.", fx: "Pastikan kolom Tgl Voucher terisi di laporan WMS." });
  const q0 = V.filter((v) => !v.qty).length;
  if (q0) a.push({ lv: "warn", t: `${q0} voucher dengan Qty 0 atau bukan angka`, d: "Perbandingan dengan count foto jadi tidak berarti.", fx: "Cek kolom Qty di laporan WMS." });
  const dv = V.length - new Set(V.map((v) => v.k)).size;
  if (dv) a.push({ lv: "warn", t: `${dv} nomor voucher muncul lebih dari sekali`, d: "Qty tiap baris dihitung terpisah sehingga total bisa membengkak.", fx: "Hapus baris ganda di laporan WMS lalu impor ulang." });
  if (bad.length) a.push({ lv: "warn", t: `${bad.length} nama foto tidak terbaca 7 angka`, d: `Contoh: ${bad.slice(0, 3).join(", ")}. Foto ini diabaikan.`, fx: "Perbaiki penamaan foto agar diawali 7 digit nomor voucher." });
  const o = R.filter((r) => r.st === "ocr").length;
  if (o) a.push({ lv: "warn", t: `${o} foto gagal dibaca (count kosong)`, d: "Voucher terkait berstatus OCR gagal.", fx: "Foto ulang atau isi Total Count manual di rekap, lalu impor ulang." });
  const orp = R.filter((r) => r.st === "or").length;
  if (orp) a.push({ lv: "info", t: `${orp} foto tanpa voucher`, d: "Nomor ada dalam rentang voucher tetapi tidak ada di laporan.", fx: "Cek salah ketik nomor, atau pastikan laporan WMS lengkap." });
  if (out) a.push({ lv: "info", t: `${fmt(out)} foto di luar rentang nomor voucher`, d: "Tidak ditampilkan, biasanya dari periode lain.", fx: "Abaikan bila memang beda periode." });
  const vr = R.filter((r) => r.st !== "or");
  const nf = vr.filter((r) => r.st === "no").length;
  if (vr.length && nf / vr.length > 0.3) a.push({ lv: "warn", t: `${Math.round((nf / vr.length) * 100)}% voucher belum ada foto`, d: "Terlalu banyak untuk kondisi normal, rekap foto kemungkinan belum lengkap atau beda periode.", fx: "Pastikan rekap foto mencakup tanggal yang sama dengan laporan voucher." });
  return a;
}

export const tsEngine: Engine = {
  kind: "typescript",
  version: "ts-3",
  prepareVouchers,
  preparePhotos,
  reconcile,
};
