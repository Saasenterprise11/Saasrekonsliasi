/**
 * Diagnosis pencocokan: menjawab "kenapa hasilnya tidak cocok?" dari data yang benar-benar termuat.
 * Fungsi murni; hasilnya masuk ke daftar Pemeriksaan data (sebab + solusi dalam bahasa sederhana).
 */
import type { Issue, Photo, Row, Voucher } from "./engine/types";
import { photoKey } from "./engine/ts-engine";
import { isClosed } from "./merge";

export interface DiagInput { vouchers: Voucher[]; photos: Photo[]; rows: Row[] }

const fmt = (n: number) => n.toLocaleString("id-ID");
const min = (a: number[]) => a.reduce((m, x) => (x < m ? x : m), Infinity);
const max = (a: number[]) => a.reduce((m, x) => (x > m ? x : m), -Infinity);
const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];

export function diagnose({ vouchers, photos, rows }: DiagInput): Issue[] {
  const out: Issue[] = [];
  if (!vouchers.length || !photos.length) return out;

  const vnums = vouchers.map((v) => +v.k);
  const vlo = min(vnums), vhi = max(vnums);
  const pset = new Set<string>();
  for (const p of photos) { const k = photoKey(p.n); if (k) pset.add(k); }
  const pnums = [...pset].map(Number);

  if (!pnums.length) {
    out.push({ lv: "err", t: "Tidak ada nomor foto yang terbaca", d: "Tidak satu pun nama foto memuat nomor voucher 7 angka, jadi tidak ada yang bisa dicocokkan.", fx: "Periksa kolom Nama Foto di rekap (contoh isi: 4039123 atau 4039123(1))." });
    return out;
  }
  const plo = min(pnums), phi = max(pnums);
  const covered = vouchers.filter((v) => pset.has(v.k));
  const missing = vouchers.filter((v) => !pset.has(v.k));
  const pct = covered.length / vouchers.length;

  if (!covered.length) {
    if (phi < vlo) {
      out.push({ lv: "err", t: "Rekap foto belum sampai ke nomor voucher Anda", d: `Voucher ${vlo}–${vhi}, tetapi nomor foto terbaru di rekap hanya ${phi}. Tidak ada satu pun nomor yang bertemu.`, fx: `Rekap di Google Sheet belum memuat nomor ${vlo} ke atas. Pastikan Sheet sudah diperbarui, dan tab yang dibaca benar (REKAP).` });
    } else if (plo > vhi) {
      out.push({ lv: "err", t: "Rekap foto tidak memuat data lama voucher Anda", d: `Voucher ${vlo}–${vhi}, tetapi nomor foto paling lama di rekap ${plo}. Tidak ada satu pun nomor yang bertemu.`, fx: "Rekap sudah terpotong atau memakai tab/Sheet lain. Cari nomor voucher Anda di Sheet; bila tidak ada, ganti ke Sheet/tab yang memuat tanggal voucher ini." });
    } else {
      out.push({ lv: "err", t: "Rentang nomor bertemu, tetapi tidak ada nomor yang sama", d: `Voucher ${vlo}–${vhi}; foto ${plo}–${phi}. Nomor di kedua sisi berbeda penomorannya.`, fx: "Periksa apakah laporan voucher dan rekap foto berasal dari lokasi/site yang sama." });
    }
  } else if (pct < 0.5) {
    out.push({ lv: "warn", t: `Hanya ${Math.round(pct * 100)}% voucher yang punya foto (${fmt(covered.length)} dari ${fmt(vouchers.length)})`, d: `Foto terbaca ${plo}–${phi}; voucher ${vlo}–${vhi}. Contoh voucher tanpa foto: ${missing.slice(0, 5).map((v) => v.k).join(", ")}.`, fx: "Rekap foto kemungkinan belum lengkap untuk voucher ini (belum diproses Counthings atau Sheet belum diperbarui)." });
  } else if (pct < 0.9) {
    out.push({ lv: "info", t: `${fmt(missing.length)} voucher (${Math.round((1 - pct) * 100)}%) belum punya foto`, d: `Contoh: ${missing.slice(0, 5).map((v) => v.k).join(", ")}.`, fx: "Bila foto seharusnya ada, cek rekap Sheet untuk nomor tersebut." });
  }

  // Selisih sistematis: hampir semua voucher selisih dengan rasio yang sama (mis. count selalu setengah qty)
  const ratios = rows.filter((r) => r.st !== "or" && r.cnt != null && r.qty != null && r.qty > 0).map((r) => (r.cnt as number) / (r.qty as number)).sort((a, b) => a - b);
  if (ratios.length >= 20) {
    const med = quantile(ratios, 0.5), spread = quantile(ratios, 0.75) - quantile(ratios, 0.25);
    if (Math.abs(med - 1) > 0.05 && spread < 0.1 * med) {
      out.push({ lv: "warn", t: `Selisih sistematis: count ≈ ${med.toFixed(2).replace(".", ",")} × qty pada hampir semua voucher`, d: "Polanya seragam, jadi bukan salah hitung satu per satu. Biasanya satuan berbeda (batang vs ikat), kolom Qty yang dipakai bukan yang dimaksud, atau foto hanya mencakup sebagian muatan.", fx: "Periksa kolom Qty di laporan WMS dan satuan hitungan Counthings." });
    } else {
      const bad = ratios.filter((x) => Math.abs(x - 1) > 1e-9).length / ratios.length;
      if (bad > 0.6) out.push({ lv: "warn", t: `${Math.round(bad * 100)}% voucher berfoto punya selisih`, d: "Selisih terlalu banyak untuk kebetulan, tetapi tidak seragam.", fx: "Periksa aturan foto ganda (menu Data), format tanggal foto, dan kualitas foto." });
    }
  }

  const open = vouchers.filter((v) => v.vs && !isClosed(v.vs)).length;
  if (open) out.push({ lv: "info", t: `${fmt(open)} voucher belum Close di WMS`, d: "Qty voucher yang belum Close masih bisa berubah, jadi hasilnya sementara.", fx: "Upload laporan terbaru setelah voucher Close." });
  const zero = vouchers.filter((v) => v.qty === 0).length;
  if (zero) out.push({ lv: "info", t: `${fmt(zero)} voucher ber-qty 0`, d: "Voucher tanpa qty tidak bisa dicocokkan dengan hitungan foto.", fx: "Periksa voucher tersebut di WMS." });

  const rank = { err: 0, warn: 1, info: 2, ok: 3 } as const;
  return out.sort((a, b) => rank[a.lv] - rank[b.lv]);
}
