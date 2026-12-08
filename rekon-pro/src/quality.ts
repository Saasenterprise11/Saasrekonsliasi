/** Pemeriksaan lanjutan di atas hasil mesin (tidak mengubah status/rekonsiliasi; hanya peringatan tambahan). */
import type { Issue, Row } from "./engine/types";

const eg = (a: string[]) => a.slice(0, 3).join(", ") + (a.length > 3 ? ", …" : "");
const nums = (dup: string) => dup.split("/").map((x) => x.trim()).filter((x) => /^\d+$/.test(x)).map(Number);

export function qualityIssues(rows: Row[]): Issue[] {
  const vr = rows.filter((r) => r.st !== "or");
  const zero: string[] = [], conflict: string[] = [], flip: string[] = [], extreme: string[] = [], many: string[] = [];
  for (const r of vr) {
    const q = r.qty || 0;
    if (r.cnt === 0 && q > 0) zero.push(r.no);
    if (r.n >= 4) many.push(r.no);
    if (r.cnt != null && r.cnt > 0 && q > 0 && (r.cnt >= q * 3 || r.cnt * 3 <= q)) extreme.push(r.no);
    const v = nums(r.dup);
    if (new Set(v).size > 1) {
      conflict.push(r.no);
      const mx = Math.max(...v);
      if (r.d != null && Math.sign(mx - q) !== Math.sign(r.d)) flip.push(r.no);
    }
  }
  const a: Issue[] = [];
  if (zero.length) a.push({ lv: "warn", t: `${zero.length} voucher dengan count foto 0 padahal Qty > 0`, d: `Biasanya foto belum terbaca atau tidak dihitung, bukan hasil hitung nol. Contoh: ${eg(zero)}.`, fx: "Foto ulang atau isi Total Count manual di rekap, lalu impor ulang." });
  if (conflict.length) a.push({ lv: "warn", t: `${conflict.length} voucher berfoto ganda dengan count berbeda`, d: `Hasil bergantung foto yang dipilih (${flip.length} di antaranya berubah status bila memakai count terbesar). Contoh: ${eg(conflict)}.`, fx: "Buka voucher, pastikan foto yang benar, hapus foto yang salah dari rekap." });
  if (extreme.length) a.push({ lv: "warn", t: `${extreme.length} voucher dengan selisih ekstrem (≥ 3× atau ≤ ⅓ Qty)`, d: `Kemungkinan foto tertukar, nomor voucher salah ketik, atau Qty WMS keliru. Contoh: ${eg(extreme)}.`, fx: "Cocokkan foto dengan voucher fisik." });
  if (many.length) a.push({ lv: "info", t: `${many.length} voucher difoto 4 kali atau lebih`, d: `Banyak pengulangan foto bisa berarti kesulitan membaca. Contoh: ${eg(many)}.`, fx: "" });
  return a;
}

/** Skor 0–100: porsi voucher tanpa masalah data (OCR gagal, count 0, foto ganda berbeda, selisih ekstrem). */
export function dataScore(rows: Row[]): number {
  const vr = rows.filter((r) => r.st !== "or");
  if (!vr.length) return 100;
  const bad = new Set<string>();
  for (const r of vr) {
    if (r.st === "ocr") bad.add(r.no);
  }
  for (const i of qualityIssues(vr)) for (const m of i.d.match(/\d{7}/g) ?? []) bad.add(m);
  return Math.round(100 * (1 - Math.min(bad.size, vr.length) / vr.length));
}
