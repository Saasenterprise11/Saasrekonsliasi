/**
 * Fitur yang diadopsi dari menu Clearing (App_Reporting2026), sebagai lapisan di atas hasil mesin:
 *  - validasi satuan: qty WMS = count foto x bilangan bulat (mis. 1.200 = 48 x 25), per voucher / per item / otomatis bila pola sama;
 *  - salah ketik nomor: voucher "Tidak ada foto" yang nomornya mirip foto tanpa voucher, dengan tingkat keyakinan, bisa divalidasi;
 *  - pembacaan nomor voucher WMS yang tidak rapi.
 * Mesin (TS dan Rust) tidak diubah.
 */
import type { Row, Status } from "./engine/types";

export interface ClStore {
  conv: Record<string, { f: number; by: string; at: string }>; // "v:<no>" | "i:<item huruf kecil>"
  fix: Record<string, { to: string; by: string; at: string }>;  // no voucher -> nomor foto yang benar
  rej: Record<string, 1>;                                       // "c:<item>" (tolak otomatis satuan) | "t:<no>" (tolak saran salah ketik)
}
export const emptyCl = (): ClStore => ({ conv: {}, fix: {}, rej: {} });

export interface RowAdj {
  conv?: { f: number; scope: "v" | "i" | "auto"; by: string; was: { st: Status; d: number | null } };
  sat?: { f: number; n: number };
  fx?: { to: string; by: string };
  mr?: { k: string; rank: "qty sama" | "belum terverifikasi"; cnt: number | null };
}

/** Nomor voucher dari sel laporan WMS yang tidak rapi: awalan huruf/"No.", apostrof, spasi, banyak nomor, nomor terselip. Ambil yang pertama. */
export function voucherNoTolerant(x: unknown): string | null {
  const t = String(x == null ? "" : x);
  for (const p of t.split(/[\s,;/|]+/)) {
    const m = p.replace(/^[^\d]+/, "").match(/^(\d{7})/);
    if (m) return m[1];
  }
  const re = /(^|\D)(\d{7})(?!\d)/g;
  const m = re.exec(t);
  return m ? m[2] : null;
}

/** Dua nomor sama panjang yang beda satu angka, atau dua angka bersebelahan tertukar. */
export function nearV(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  let d = 0, p = -1;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { d++; if (d === 1) p = i; if (d > 2) return false; }
  return d === 1 || (d === 2 && a[p] === b[p + 1] && a[p + 1] === b[p]);
}

const EPS = 1e-6;
const same = (a: number, b: number) => Math.abs(a - b) <= Math.max(EPS, Math.abs(a) * 1e-9);
export const itemKey = (r: Row) => String(r.item ?? "").trim().toLowerCase();

/** Faktor saran satuan: qty = count x f (f bulat >= 2) atau count = qty x r (f = 1/r). null bila tidak bilangan bulat. */
export function convFactor(qty: number, cnt: number): number | null {
  if (!(qty > 0 && cnt > 0) || same(qty, cnt)) return null;
  const r = qty / cnt;
  if (r >= 2 && r <= 10000 && Math.abs(r - Math.round(r)) < 1e-9) return Math.round(r);
  const r2 = cnt / qty;
  if (r2 >= 2 && r2 <= 10000 && Math.abs(r2 - Math.round(r2)) < 1e-9) return 1 / Math.round(r2);
  return null;
}
export const convText = (f: number) => (f >= 1 ? `1 hitungan foto = ${f.toLocaleString("id-ID")} satuan WMS` : `${Math.round(1 / f).toLocaleString("id-ID")} hitungan foto = 1 satuan WMS`);

const stOf = (qty: number | null, cnt: number | null): { st: Status; d: number | null } =>
  cnt == null ? { st: "ocr", d: null } : qty == null ? { st: "ocr", d: null } : { st: cnt - qty > 0 ? "cl" : cnt - qty < 0 ? "wl" : "ok", d: cnt - qty };

export interface ClResult { rows: Row[]; conv: number; fixed: number; sugSat: number; sugTypo: number }

export function applyClearing(input: Row[], store: ClStore, by = "-"): ClResult {
  let rows: Row[] = input.map((r) => ({ ...r }));

  // 1) salah ketik yang sudah divalidasi: voucher memakai foto bernomor "to", foto itu tidak lagi dihitung "tanpa voucher"
  const orphanIdx = new Map<string, number>();
  rows.forEach((r, i) => { if (r.st === "or") orphanIdx.set(r.no, i); });
  const drop = new Set<number>();
  let fixed = 0;
  for (const r of rows) {
    const f = store.fix[r.no];
    if (!f || r.st === "or") continue;
    const oi = orphanIdx.get(f.to);
    if (oi === undefined || drop.has(oi)) continue;
    const o = rows[oi];
    const res = stOf(r.qty, o.cnt);
    Object.assign(r, { n: o.n, cnt: o.cnt, ft: o.ft, fn: o.fn, dup: o.dup, st: res.st, d: res.d, ca: { ...(r.ca ?? {}), fx: { to: f.to, by: f.by } } });
    drop.add(oi); fixed++;
  }
  rows = rows.filter((_, i) => !drop.has(i));

  // 2) satuan: tiap voucher yang selisih tetapi qty = count x bilangan bulat
  const cand: { r: Row; f: number }[] = [];
  const stat = new Map<string, { same: number; oth: number; r: Map<number, number> }>();
  const tally = (ik: string) => { let t = stat.get(ik); if (!t) stat.set(ik, (t = { same: 0, oth: 0, r: new Map() })); return t; };
  for (const r of rows) {
    if (r.st === "or" || r.qty == null || r.cnt == null) continue;
    const ik = itemKey(r), t = ik ? tally(ik) : null;
    if (r.st === "ok") { if (t) t.same++; continue; }
    const f = convFactor(r.qty, r.cnt);
    const sv = store.conv["v:" + r.no] ?? (ik ? store.conv["i:" + ik] : undefined);
    if (sv && same(r.qty, r.cnt * sv.f)) {
      r.ca = { ...(r.ca ?? {}), conv: { f: sv.f, scope: store.conv["v:" + r.no] ? "v" : "i", by: sv.by, was: { st: r.st, d: r.d } } };
      r.st = "ok"; r.d = 0;
      continue;
    }
    if (f == null) { if (t) t.oth++; continue; }
    cand.push({ r, f });
    if (t) t.r.set(f, (t.r.get(f) ?? 0) + 1);
  }
  let conv = rows.filter((r) => r.ca?.conv).length, sugSat = 0;
  const nOf = new Map<string, number>();
  for (const { r, f } of cand) { const ik = itemKey(r); if (ik) nOf.set(ik + "|" + f, (nOf.get(ik + "|" + f) ?? 0) + 1); }
  for (const { r, f } of cand) {
    const ik = itemKey(r), t = ik ? stat.get(ik) : undefined;
    // otomatis hanya bila semua voucher item itu yang selisih punya faktor sama (>= 2 voucher) dan tidak ada yang sudah pas / selisih lain
    if (ik && t && !store.rej["c:" + ik] && t.r.size === 1 && (t.r.get(f) ?? 0) >= 2 && t.same === 0 && t.oth === 0) {
      r.ca = { ...(r.ca ?? {}), conv: { f, scope: "auto", by: `otomatis (pola sama di ${t.r.get(f)} voucher)`, was: { st: r.st, d: r.d } } };
      r.st = "ok"; r.d = 0; conv++;
    } else {
      r.ca = { ...(r.ca ?? {}), sat: { f, n: ik ? nOf.get(ik + "|" + f) ?? 1 : 1 } }; sugSat++;
    }
  }

  // 3) saran salah ketik untuk voucher tanpa foto: nomor foto tanpa voucher yang mirip
  const orphans = rows.filter((r) => r.st === "or");
  let sugTypo = 0;
  if (orphans.length) {
    for (const r of rows) {
      if (r.st !== "no" || store.rej["t:" + r.no]) continue;
      let best: { k: string; rank: "qty sama" | "belum terverifikasi"; cnt: number | null; w: number } | null = null;
      for (const o of orphans) {
        if (!nearV(o.no, r.no)) continue;
        const qe = r.qty != null && o.cnt != null && same(r.qty, o.cnt);
        const w = qe ? 1 : 0;
        if (!best || w > best.w) best = { k: o.no, rank: qe ? "qty sama" : "belum terverifikasi", cnt: o.cnt, w };
      }
      if (best) { r.ca = { ...(r.ca ?? {}), mr: { k: best.k, rank: best.rank, cnt: best.cnt } }; sugTypo++; }
    }
  }
  void by;
  return { rows, conv, fixed, sugSat, sugTypo };
}

export type Pend = { conv?: "v" | "i"; fix?: "ok" | "no" };
export type PendingAction = { kind: "conv"; scope: "v" | "i"; f: number } | { kind: "fix-ok"; to: string } | { kind: "fix-no" } | null;

/** Apa yang harus disimpan untuk satu voucher dari pilihan yang tertunda; null bila tidak ada pilihan yang berlaku. */
export function pendingAction(r: Row | undefined, p: Pend | undefined): PendingAction {
  if (!r || !p) return null;
  if (p.conv && r.ca?.sat) return { kind: "conv", scope: p.conv === "i" && itemKey(r) ? "i" : "v", f: r.ca.sat.f };
  if (p.fix === "ok" && r.ca?.mr) return { kind: "fix-ok", to: r.ca.mr.k };
  if (p.fix === "no" && r.ca?.mr) return { kind: "fix-no" };
  return null;
}
