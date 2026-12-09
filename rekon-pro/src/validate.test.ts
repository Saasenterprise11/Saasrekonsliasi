import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { NOTE_MAX, validateClearing } from "./validate";
import { QUICK } from "./ui/views";

describe("validateClearing", () => {
  it("voucher Sesuai: catatan opsional", () => { expect(validateClearing("ok", "").ok).toBe(true); expect(validateClearing("ok", "  ").ok).toBe(true); });
  it("belum sesuai: kosong/spasi ditolak", () => {
    for (const st of ["no", "ocr", "cl", "wl"] as const) for (const t of ["", "   ", "\n\t "]) { const v = validateClearing(st, t); expect(v.ok).toBe(false); expect(v.message).toMatch(/wajib/); }
  });
  it("terlalu singkat ditolak", () => { for (const t of ["ok", "abc", "a b", "1234"]) expect(validateClearing("wl", t).message).toMatch(/singkat/); });
  it("tidak bermakna ditolak (huruf berulang, tanda baca)", () => {
    for (const t of ["aaaaaa", "......", "-----", "xxxxx x", "1111111"]) expect(validateClearing("cl", t).ok).toBe(false);
  });
  it("alasan wajar diterima, termasuk semua isi cepat", () => {
    for (const t of ["Foto diulang", "Voucher dikoreksi", "lori batal, foto menyusul", ...QUICK]) expect(validateClearing("no", t).ok).toBe(true);
  });
  it("batas panjang", () => {
    expect(validateClearing("wl", "x".repeat(NOTE_MAX + 1) + " alasan").message).toMatch(/terlalu panjang/);
    expect(validateClearing("ok", "a".repeat(NOTE_MAX + 5)).ok).toBe(false);           // batas berlaku juga untuk Sesuai
    expect(validateClearing("wl", ("Foto diulang ").repeat(20).trim()).ok).toBe(true);  // 259 karakter
  });
  it("buka kembali tidak memerlukan alasan", () => { expect(validateClearing("wl", "", { reopen: true }).ok).toBe(true); });
  it("spasi di awal/akhir dan baris baru tidak menolong alasan kosong", () => {
    fc.assert(fc.property(fc.stringMatching(/^[ \t\r\n]{0,40}$/), (t) => { expect(validateClearing("no", t).ok).toBe(false); }), { numRuns: 200 });
  });
  it("pesan selalu terisi bila ditolak dan kosong bila diterima", () => {
    fc.assert(fc.property(fc.constantFrom("ok", "no", "ocr", "cl", "wl"), fc.string({ maxLength: 400 }), (st, t) => { const v = validateClearing(st, t); expect(v.ok ? v.message === "" : v.message.length > 0).toBe(true); }), { numRuns: 500 });
  });
});
