import { photoKey, vtk } from "./engine/ts-engine";
import type { Photo } from "./engine/types";

const RE_NAME_TS = /_(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})/;

const keyOf = (d: Date): number =>
  ((d.getFullYear() * 100 + d.getMonth() + 1) * 100 + d.getDate()) * 1_000_000 + d.getHours() * 10_000 + d.getMinutes() * 100 + d.getSeconds();

/**
 * Kunci waktu satu foto (angka yang bisa diurutkan). Format tanggal di Sheet bisa bercampur
 * (bulan/hari di baris lama, hari/bulan di baris baru), jadi:
 * 1) pakai cap waktu di NAMA foto bila ada (_2026-12-08-024545), karena tidak ambigu;
 * 2) bila tidak, coba dua tafsir tanggal dan ambil yang tidak di masa depan dan paling dekat dengan sekarang.
 */
export function photoTimeKey(p: Photo, now: Date = new Date()): number {
  const m = RE_NAME_TS.exec(p.n);
  if (m) return ((+m[1] * 100 + +m[2]) * 100 + +m[3]) * 1_000_000 + +m[4] * 10_000 + +m[5] * 100 + +m[6];
  const limit = keyOf(new Date(now.getTime() + 6 * 3_600_000));
  let best = 0;
  for (const order of ["dmy", "mdy"] as const) {
    const k = vtk(p.t, order);
    if (k > 0 && k <= limit && k > best) best = k;
  }
  return best;
}

/** n foto terbaru menurut waktu foto, terbaru di urutan pertama. Seri dibuka oleh posisi baris (yang lebih bawah lebih baru). */
export function newestPhotos(photos: Photo[], n = 6, now: Date = new Date()): Photo[] {
  return photos
    .map((p, i) => ({ p, i, k: photoTimeKey(p, now) }))
    .sort((a, b) => b.k - a.k || b.i - a.i)
    .slice(0, n)
    .map((x) => x.p);
}

const uniqMemo = new WeakMap<Photo[], number>();
/**
 * Jumlah foto menurut nomor voucher (7 angka depan nama foto): beberapa foto dengan angka depan yang sama
 * (foto ganda, "4051550(1)", "4051550_2026-...") dihitung SATU. Dipakai untuk membandingkan total foto dengan total voucher.
 */
export function uniquePhotoCount(photos: Photo[]): number {
  const hit = uniqMemo.get(photos);
  if (hit !== undefined) return hit;
  const set = new Set<string>();
  for (const p of photos) { const k = photoKey(p.n); if (k) set.add(k); }
  uniqMemo.set(photos, set.size);
  return set.size;
}

/** Kunci waktu (YYYYMMDDHHMMSS) -> "DD/MM/YYYY HH:MM:SS" (hari/bulan, seperti menu Clearing). */
export function formatTimeKey(k: number): string {
  const d = Math.floor(k / 1_000_000), t = k % 1_000_000, p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(d % 100)}/${p(Math.floor(d / 100) % 100)}/${Math.floor(d / 10_000)} ${p(Math.floor(t / 10_000))}:${p(Math.floor(t / 100) % 100)}:${p(t % 100)}`;
}

/**
 * Samakan waktu semua foto ke format hari/bulan yang tidak ambigu, seperti menu Clearing yang selalu membaca hari/bulan.
 * Sheet bisa bercampur (baris lama bulan/hari, baris baru hari/bulan), jadi tiap baris diputuskan sendiri lewat photoTimeKey.
 * Baris yang waktunya tidak terbaca dibiarkan apa adanya.
 */
export function normalizePhotoTimes(photos: Photo[], now: Date = new Date()): Photo[] {
  return photos.map((p) => {
    const k = photoTimeKey(p, now);
    return k > 0 ? { ...p, t: formatTimeKey(k) } : p;
  });
}
