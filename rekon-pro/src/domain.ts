/** Logika tampilan murni: cakupan peran/filter, KPI, rekap, ekspor. Tanpa DOM. */
import type { Row, Status } from "./engine/types";

export const STATUS_KEYS: Status[] = ["ok", "no", "cl", "wl", "ocr", "or"];
export const STATUS_LABEL: Record<Status, string> = {
  ok: "Sesuai",
  no: "Tidak ada foto",
  cl: "Counthings lebih",
  wl: "Counthings kurang",
  ocr: "OCR gagal",
  or: "Foto tanpa voucher",
};
export const STATUS_HELP: Record<Status, [string, string]> = {
  ok: ["Qty WMS sama dengan count foto.", "Tidak perlu tindakan."],
  no: ["Tidak ada foto dengan nomor voucher ini.", "Cek apakah lori sudah difoto, minta foto diunggah lalu impor rekap terbaru. Bila memang tidak ada, tulis catatan."],
  cl: ["Count foto lebih besar dari qty WMS.", "Cek fisik lori, mungkin voucher belum dikoreksi atau foto memuat pipa lori lain. Minta koreksi voucher bila terbukti."],
  wl: ["Qty WMS lebih besar dari count foto.", "Foto mungkin menghitung kurang (pipa tertutup/terpotong) atau stok fisik kurang. Foto ulang atau hitung ulang fisik."],
  ocr: ["Foto ada, tetapi angka count tidak terbaca.", "Foto ulang atau isi Total Count manual di rekap, lalu impor ulang."],
  or: ["Ada foto bernomor yang tidak ada di laporan voucher.", "Cek salah ketik nomor pada foto, atau voucher belum masuk laporan WMS."],
};

export const GROUPS = ["A", "B", "C", "D"] as const;
export type Role = "shift" | "spv" | "admin";
export const ROLE_LABEL: Record<Role, string> = { shift: "Team Shift", spv: "Supervisor", admin: "Admin" };

export interface Me { role: Role; group: string; name: string }
export type SortKey = "no" | "d" | "qty";

export interface Filters {
  st: string; // all | fu | dup | status
  gr: string;
  sh: string;
  dt: string;
  item: string;
  q: string;
  sk: SortKey;
  sd: 1 | -1;
}
export const defaultFilters = (): Filters => ({ st: "all", gr: "all", sh: "all", dt: "all", item: "", q: "", sk: "no", sd: 1 });

export interface NoteEntry { note?: string; done?: boolean; by?: string; at?: string; doneBy?: string; doneAt?: string }
export type Notes = Record<string, NoteEntry>;
export type Qad = Record<string, string | number>;

export const isLead = (me: Me) => me.role !== "shift";
/** Import data & Google Sheet: Supervisor dan Admin (Team Shift hanya melihat dan mencatat). */
/** Semua peran boleh impor: Team Shift yang menyusun laporan, mengimpor, dan memeriksa datanya. */
export const canImport = (_me: Me) => true;
export const isDone = (r: Row, notes: Notes) => !!notes[r.no]?.done;
/** Hanya voucher dari laporan WMS yang diunggah; foto tanpa voucher ("or") tidak ikut tindak lanjut. */
export const needsFollowUp = (r: Row, notes: Notes) => r.st !== "ok" && r.st !== "or" && !isDone(r, notes);
const p2 = (n: number) => String(n).padStart(2, "0");
/** Tanggal lokal perangkat, format YYYY-MM-DD. */
export const todayISO = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** Jam mulai tiap shift (sama dengan data contoh): shift 3 mulai 23.00 dan berakhir 07.00 hari berikutnya. */
export const SHIFT_START: Record<string, number> = { "1": 7, "2": 15, "3": 23 };
const SH_ORDER = ["1", "2", "3"];
const hh = (n: number) => `${p2(n % 24)}.00`;
export const shiftWindow = (sh: string) => {
  const i = SH_ORDER.indexOf(sh);
  return i < 0 ? "" : `${hh(SHIFT_START[sh])}–${hh(SHIFT_START[SH_ORDER[(i + 1) % SH_ORDER.length]])}`;
};
/** Shift yang sedang berjalan menurut jam perangkat. Dini hari sebelum 07.00 masih shift 3 milik tanggal kemarin. */
export function currentShift(now = new Date()): { tgl: string; sh: string } {
  const h = now.getHours();
  const sh = h >= SHIFT_START["3"] || h < SHIFT_START["1"] ? "3" : h >= SHIFT_START["2"] ? "2" : "1";
  const d = new Date(now);
  if (h < SHIFT_START["1"]) d.setDate(d.getDate() - 1);
  return { tgl: todayISO(d), sh };
}
/** Peran shift: QAD shift lampau yang sudah terisi terkunci; yang lupa diisi tetap boleh diisi lewat Riwayat. */
export const qadLocked = (key: string, filled: boolean, me: Me, now = new Date()) => {
  const c = currentShift(now);
  return me.role === "shift" && filled && key !== `${c.tgl}|${c.sh}`;
};
/** "Hari kerja" shift: berganti pukul 07.00, bukan tengah malam. */
export const shiftDay = (now = new Date()) => currentShift(now).tgl;
/** Peran shift hanya melihat grupnya pada hari kerja ini (anyDay=true untuk riwayat QAD). */
export const visibleToMe = (r: Row, me: Me, today = shiftDay(), anyDay = false) =>
  me.role !== "shift" || (r.gr === me.group && (anyDay || r.tgl === today));

export function inScope(r: Row, me: Me, f: Filters, useQuery: boolean, skip?: "gs" | "item"): boolean {
  if (!visibleToMe(r, me)) return false;
  if (f.dt !== "all" && r.tgl !== f.dt) return false;
  if (skip !== "gs" && ((f.gr !== "all" && r.gr !== f.gr) || (f.sh !== "all" && r.sh !== f.sh))) return false;
  if (skip !== "item" && f.item && r.item !== f.item) return false;
  if (useQuery && f.q) {
    const q = f.q.toUpperCase();
    if (!(r.no.includes(q) || String(r.lo || "").toUpperCase().includes(q))) return false;
  }
  return true;
}

export const scoped = (rows: Row[], me: Me, f: Filters) => rows.filter((r) => inScope(r, me, f, false));

const sortVal = (r: Row, sk: SortKey): string | number =>
  sk === "no" ? r.no : sk === "d" ? (r.d == null ? -1e12 : r.d) : r.qty == null ? -1 : r.qty;

/** Baris yang tampil di tabel (semua filter + tab status + urutan). */
export function tableRows(rows: Row[], me: Me, f: Filters, notes: Notes): Row[] {
  return rows
    .filter((r) => {
      if (!inScope(r, me, f, true)) return false;
      if (f.st === "all") return r.st !== "or"; // bawaan: hanya voucher yang diunggah; foto tanpa voucher lewat filter "Tanpa voucher"
      if (f.st === "dup") return !!r.dup;
      if (f.st === "fu") return needsFollowUp(r, notes);
      return r.st === f.st;
    })
    .sort((a, b) => {
      const x = sortVal(a, f.sk), y = sortVal(b, f.sk);
      return (x < y ? -1 : x > y ? 1 : 0) * f.sd;
    });
}

export const sumQty = (a: Row[]) => a.reduce((s, r) => s + (r.qty || 0), 0);
export const sumCnt = (a: Row[]) => a.reduce((s, r) => s + (r.cnt || 0), 0);

export interface Kpis {
  total: number; // voucher dalam cakupan (tanpa foto-tanpa-voucher)
  ok: number;
  pct: number;
  withPhoto: number;
  qty: number;
  count: number;
  selisih: number;
  noPhotoQty: number;
  followUp: number;
  checked: number;
  byStatus: Record<Status, number>;
  scopeSize: number;
}

export function kpis(rows: Row[], me: Me, f: Filters, notes: Notes): Kpis {
  const sc = scoped(rows, me, f);
  const vr = sc.filter((r) => r.st !== "or");
  const wf = vr.filter((r) => r.cnt != null);
  const byStatus = { ok: 0, no: 0, cl: 0, wl: 0, ocr: 0, or: 0 } as Record<Status, number>;
  for (const r of sc) byStatus[r.st]++;
  return {
    total: vr.length,
    ok: byStatus.ok,
    pct: vr.length ? (byStatus.ok / vr.length) * 100 : 0,
    withPhoto: vr.filter((r) => r.n > 0).length,
    qty: sumQty(vr),
    count: sumCnt(wf),
    selisih: sumCnt(wf) - sumQty(wf),
    noPhotoQty: sumQty(vr.filter((r) => r.st === "no")),
    followUp: sc.filter((r) => needsFollowUp(r, notes)).length,
    checked: sc.filter((r) => r.st !== "ok" && r.st !== "or" && isDone(r, notes)).length,
    byStatus,
    scopeSize: sc.length,
  };
}

export interface ItemStat { item: string; d: number; n: number }
/** Item dengan selisih terbesar; mengabaikan filter item. */
export function itemStats(rows: Row[], me: Me, f: Filters, mode: "d" | "n", limit = 8): ItemStat[] {
  const m = new Map<string, ItemStat>();
  for (const r of rows) {
    if (r.st === "or" || !inScope(r, me, f, false, "item")) continue;
    const o = m.get(r.item) ?? { item: r.item, d: 0, n: 0 };
    if (r.cnt != null && r.qty != null) o.d += r.cnt - r.qty;
    if (r.st !== "ok") o.n++;
    m.set(r.item, o);
  }
  const val = (o: ItemStat) => (mode === "d" ? o.d : o.n);
  return [...m.values()]
    .filter((o) => val(o) !== 0)
    .sort((a, b) => Math.abs(val(b)) - Math.abs(val(a)))
    .slice(0, limit);
}

export interface GroupShift {
  key: string;
  tgl: string;
  gr: string;
  sh: string;
  total: number;
  withPhoto: number;
  selisih: number;
  byStatus: Partial<Record<Status, number>>;
}
/** Per tanggal-grup-shift; mengabaikan filter grup dan shift. */
export function groupShift(rows: Row[], me: Me, f: Filters): GroupShift[] {
  const g = new Map<string, Row[]>();
  for (const r of rows) {
    if (r.st === "or" || !inScope(r, me, f, false, "gs")) continue;
    const k = `${r.tgl}|${r.gr}|${r.sh}`;
    (g.get(k) ?? g.set(k, []).get(k)!).push(r);
  }
  return [...g.keys()].sort().map((key) => {
    const a = g.get(key)!;
    const [tgl, gr, sh] = key.split("|");
    const byStatus: Partial<Record<Status, number>> = {};
    for (const r of a) byStatus[r.st] = (byStatus[r.st] ?? 0) + 1;
    const wf = a.filter((r) => r.cnt != null);
    return { key, tgl, gr, sh, total: a.length, withPhoto: a.filter((r) => r.n > 0).length, selisih: sumCnt(wf) - sumQty(wf), byStatus };
  });
}

export interface QadRow { key: string; tgl: string; sh: string; wms: number; cnt: number; abnormal: number; qad: string; status: "Belum diisi" | "OK" | "Selisih" }
/** Rekap per tanggal & shift (sheet REKAP DATA). */
export function qadRecap(rows: Row[], me: Me, f: Filters, qad: Qad, anyDay = false): QadRow[] {
  const m = new Map<string, { tgl: string; sh: string; wms: number; cnt: number; abnormal: number }>();
  for (const r of rows) {
    if (r.st === "or" || !visibleToMe(r, me, undefined, anyDay) || !r.tgl) continue;
    if (f.dt !== "all" && r.tgl !== f.dt) continue;
    const k = `${r.tgl}|${r.sh}`;
    const o = m.get(k) ?? { tgl: r.tgl, sh: r.sh, wms: 0, cnt: 0, abnormal: 0 };
    o.wms += r.qty || 0;
    if (r.cnt != null) o.cnt += r.cnt;
    if (r.st !== "ok") o.abnormal++;
    m.set(k, o);
  }
  return [...m.keys()].sort().map((key) => {
    const o = m.get(key)!;
    const q = qad[key];
    const filled = q != null && q !== "";
    const status = !filled ? "Belum diisi" : +q === o.wms && o.wms === o.cnt ? "OK" : "Selisih";
    return { key, ...o, qad: filled ? String(q) : "", status };
  });
}

// ------------------------------------------------------------------ ekspor

export const CSV_HEAD = ["No Voucher", "PIC Timbang", "No Lori", "Tanggal", "Grup", "Shift", "Qty WMS", "Count Foto", "Selisih", "Keterangan", "Jml Foto", "Waktu Foto", "Status Cek", "Catatan", "Catatan Oleh"];

export function exportMatrix(rows: Row[], notes: Notes): (string | number)[][] {
  return [CSV_HEAD as (string | number)[]].concat(
    rows.map((r) => {
      const n = notes[r.no] ?? {};
      return [
        r.no, r.pic || "", r.lo || "", r.tgl, r.gr, r.sh,
        r.qty ?? "", r.cnt ?? "", r.d ?? "",
        STATUS_LABEL[r.st] + (r.dup ? ` (foto ganda: ${r.dup})` : "") + (r.ca?.conv ? " (satuan divalidasi)" : "") + (r.ca?.fx ? ` (salah ketik, foto ${r.ca.fx.to})` : ""),
        r.n, r.ft, n.done ? "Sudah dicek" : r.st === "ok" ? "" : "Belum", n.note || "", n.by || "",
      ];
    }),
  );
}

/** Semua kolom diberi tanda kutip, sama seperti aplikasi lama. */
export const toCsv = (m: (string | number)[][]) =>
  m.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
export const toTsv = (m: (string | number)[][]) => m.map((r) => r.join("\t")).join("\n");

export function loriTsv(rows: Row[]): string {
  return "No Voucher\tNo Lori\tTanggal\tGrup\tShift\n" + rows.map((r) => [r.no, r.lo || "-", r.tgl, r.gr, r.sh].join("\t")).join("\n");
}
