/**
 * Validasi clearing: voucher yang belum sesuai wajib punya alasan yang bermakna sebelum disimpan atau ditandai selesai.
 * Fungsi murni (tanpa DOM) supaya aturannya bisa diuji dan dipakai di UI maupun state.
 */
import type { Status } from "./engine/types";

export const NOTE_MAX = 300;
export const NOTE_MIN = 5;

export interface Validation { ok: boolean; message: string }
const OK: Validation = { ok: true, message: "" };

/** Alasan untuk voucher bukan "Sesuai" wajib; untuk "Sesuai" catatan hanya opsional. */
export const noteRequired = (st: Status) => st !== "ok";

export function validateClearing(st: Status, raw: string, opts: { reopen?: boolean } = {}): Validation {
  const note = raw.replace(/\s+/g, " ").trim();
  if (note.length > NOTE_MAX) return { ok: false, message: `Alasan terlalu panjang (maks ${NOTE_MAX} karakter, sekarang ${note.length}).` };
  if (opts.reopen || !noteRequired(st)) return OK;
  if (!note) return { ok: false, message: "Alasan wajib diisi untuk voucher yang belum sesuai." };
  const alnum = note.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (note.length < NOTE_MIN || alnum.length < 3) return { ok: false, message: `Alasan terlalu singkat. Tulis minimal ${NOTE_MIN} karakter, mis. "Foto diulang".` };
  if (new Set(alnum).size < 3) return { ok: false, message: "Alasan tidak bermakna. Jelaskan penyebab selisih atau tindakan yang diambil." };
  return OK;
}
