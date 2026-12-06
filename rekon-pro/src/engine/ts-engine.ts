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
export function vkey(n: unknown): string | null {
  let d = "";
  for (const c of String(n == null ? "" : n).trim()) {
    if (c >= "0" && c <= "9") {
      d += c;
      if (d.length === 7) return d;
    } else if (c !== " " && c !== " ") break;
  }
  return null;
}

/** Kunci urut waktu foto (bulan/hari/tahun jam:menit); 0 bila tak terbaca. */
export function vtk(t: unknown): number {
  const m = String(t || "").match(/(\d+)\D(\d+)\D(\d{4})\D+(\d+):(\d+)/);
  return m ? ((+m[3] * 100 + +m[1]) * 100 + +m[2]) * 10000 + +m[4] * 100 + +m[5] : 0;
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

function reconcile({ vouchers, photos, mode }: ReconInput): ReconOutput {
  const bad: string[] = [];
  const fm = new Map<string, Cand[]>();
  for (const r of photos) {
    const k = vkey(r.n);
    if (!k) { bad.push(r.n); continue; }
    let a = fm.get(k);
    if (!a) fm.set(k, (a = []));
    a.push({ n: r.n, c: r.c, t: r.t, tk: vtk(r.t) });
  }

  const pick = (a: Cand[]): Cand | null => {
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
    const st: Status = !a.length ? "no" : !p ? "ocr" : (d as number) > 0 ? "cl" : (d as number) < 0 ? "wl" : "ok";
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
  return { rows: all, bad, out_of_range: out, issues: checks(vouchers, all, bad, out) };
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
  version: "ts-1",
  prepareVouchers,
  preparePhotos,
  reconcile,
};
