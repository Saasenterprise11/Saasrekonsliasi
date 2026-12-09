/**
 * Menggabungkan voucher hasil upload dengan data yang sudah ada TANPA dobel.
 * Kunci = nomor voucher (7 angka). Status WMS "Close" bersifat final.
 *
 * Aturan (existing = data tersimpan, incoming = hasil upload):
 *  - nomor baru                       → ditambahkan
 *  - existing sudah Close             → dilewati (tidak dobel, tidak ditimpa); bila qty berbeda dicatat sebagai konflik
 *  - existing belum Close, incoming Close → diperbarui menjadi Close ("naik status")
 *  - existing belum Close, incoming belum → diperbarui dengan data terbaru
 */
import type { Voucher } from "./engine/types";

/** "Close", "Closed", "close" … = final di WMS. */
export const isClosed = (status?: string): boolean => /^close/i.test((status ?? "").trim());

export interface Conflict { k: string; lama: number; baru: number }
export interface MergeStats {
  added: number;
  /** existing belum Close, diperbarui dengan data terbaru (termasuk naik status) */
  updated: number;
  /** subset updated: sekarang Close */
  promoted: number;
  /** existing sudah Close: tidak diubah */
  skippedClosed: number;
  unchanged: number;
  conflicts: Conflict[];
}

const same = (a: Voucher, b: Voucher) =>
  a.tgl === b.tgl && a.sh === b.sh && a.gr === b.gr && a.item === b.item && a.mc === b.mc && a.lo === b.lo && a.pic === b.pic && a.qty === b.qty && (a.vs ?? "") === (b.vs ?? "");

export function mergeVouchers(existing: Voucher[], incoming: Voucher[]): { merged: Voucher[]; stats: MergeStats } {
  const stats: MergeStats = { added: 0, updated: 0, promoted: 0, skippedClosed: 0, unchanged: 0, conflicts: [] };
  const merged = existing.slice();
  const at = new Map<string, number>();
  merged.forEach((v, i) => at.set(v.k, i));
  for (const v of incoming) {
    const i = at.get(v.k);
    if (i === undefined) { at.set(v.k, merged.length); merged.push(v); stats.added++; continue; }
    const e = merged[i];
    if (isClosed(e.vs)) {
      stats.skippedClosed++;
      if (e.qty !== v.qty) stats.conflicts.push({ k: v.k, lama: e.qty, baru: v.qty });
    } else if (same(e, v)) {
      stats.unchanged++;
    } else {
      merged[i] = v; stats.updated++;
      if (isClosed(v.vs)) stats.promoted++;
    }
  }
  return { merged, stats };
}
