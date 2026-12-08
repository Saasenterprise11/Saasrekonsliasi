import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { isClosed, mergeVouchers } from "./merge";
import type { Voucher } from "./engine/types";
import { ingestVouchers } from "./ingest";
import { tsEngine } from "./engine/ts-engine";

const v = (k: number, qty: number, vs?: string, extra: Partial<Voucher> = {}): Voucher => ({ k: String(4000000 + k), tgl: "2026-10-19", sh: "2", gr: "A", item: "PIPA", mc: "", lo: "L", pic: "", qty, ...(vs ? { vs } : {}), ...extra });

describe("isClosed", () => {
  it("mengenali Close/Closed, bukan status lain", () => {
    for (const s of ["Close", "close", " Closed ", "CLOSE"]) expect(isClosed(s)).toBe(true);
    for (const s of ["Selesai Timbang", "Open", "", undefined]) expect(isClosed(s)).toBe(false);
  });
});

describe("mergeVouchers: aturan", () => {
  it("nomor baru ditambahkan", () => {
    const { merged, stats } = mergeVouchers([v(1, 10, "Close")], [v(2, 20, "Close")]);
    expect(merged.map((x) => x.k)).toEqual(["4000001", "4000002"]); expect(stats.added).toBe(1);
  });
  it("yang sudah Close TIDAK dobel dan TIDAK ditimpa", () => {
    const { merged, stats } = mergeVouchers([v(1, 10, "Close")], [v(1, 10, "Close"), v(1, 99, "Selesai Timbang")]);
    expect(merged).toHaveLength(1); expect(merged[0].qty).toBe(10); expect(stats.skippedClosed).toBe(2); expect(stats.conflicts).toEqual([{ k: "4000001", lama: 10, baru: 99 }]);
  });
  it("belum Close lalu Close: naik status", () => {
    const { merged, stats } = mergeVouchers([v(1, 10, "Selesai Timbang")], [v(1, 12, "Close")]);
    expect(merged[0]).toMatchObject({ qty: 12, vs: "Close" }); expect(stats.promoted).toBe(1); expect(stats.updated).toBe(1);
  });
  it("belum Close dua kali: data terbaru dipakai; identik = tidak berubah", () => {
    expect(mergeVouchers([v(1, 10, "Selesai Timbang")], [v(1, 11, "Selesai Timbang")]).merged[0].qty).toBe(11);
    expect(mergeVouchers([v(1, 10, "Selesai Timbang")], [v(1, 10, "Selesai Timbang")]).stats.unchanged).toBe(1);
  });
  it("data lama tanpa status (versi lama aplikasi) diperbarui, tidak dobel", () => {
    const { merged } = mergeVouchers([v(1, 10)], [v(1, 10, "Close")]); expect(merged).toHaveLength(1); expect(merged[0].vs).toBe("Close");
  });
});

describe("mergeVouchers: invarian acak", () => {
  const vArb = fc.record({ k: fc.integer({ min: 0, max: 40 }), qty: fc.integer({ min: 1, max: 999 }), vs: fc.constantFrom(undefined, "Close", "Selesai Timbang", "Open") })
    .map((x) => v(x.k, x.qty, x.vs));
  const listArb = fc.array(vArb, { maxLength: 40 });
  it("tidak pernah ada nomor ganda", () => {
    fc.assert(fc.property(listArb, listArb, (a, b) => {
      const base = mergeVouchers([], a).merged; // existing sendiri sudah unik
      const ks = mergeVouchers(base, b).merged.map((x) => x.k); expect(new Set(ks).size).toBe(ks.length);
    }), { numRuns: 300 });
  });
  it("voucher yang sudah Close tidak pernah berubah", () => {
    fc.assert(fc.property(listArb, listArb, (a, b) => {
      const base = mergeVouchers([], a).merged; const after = mergeVouchers(base, b).merged;
      for (const e of base.filter((x) => isClosed(x.vs))) expect(after.find((x) => x.k === e.k)).toEqual(e);
    }), { numRuns: 300 });
  });
  it("idempoten: upload file yang sama dua kali = sekali", () => {
    fc.assert(fc.property(listArb, listArb, (a, b) => {
      const base = mergeVouchers([], a).merged; const once = mergeVouchers(base, b).merged;
      expect(mergeVouchers(once, b).merged).toEqual(once);
    }), { numRuns: 300 });
  });
  it("tidak ada voucher yang hilang", () => {
    fc.assert(fc.property(listArb, listArb, (a, b) => {
      const base = mergeVouchers([], a).merged; const keys = new Set(mergeVouchers(base, b).merged.map((x) => x.k));
      for (const x of [...base, ...b]) expect(keys.has(x.k)).toBe(true);
    }), { numRuns: 300 });
  });
});

describe("ingestVouchers: baris ganda di dalam satu file", () => {
  const row = (no: number, qty: number, st: string) => ({ "No Voucher": no, "Tgl Voucher": "2026-10-19", Shift: 2, Group: "A", "Nama Item": "PIPA", Qty: qty, "No Lori": "L1", "Status Voucher": st });
  const ing = (rows: object[]) => ingestVouchers(rows as never, tsEngine);
  it("qty tidak dihitung dua kali; Close didahulukan", () => {
    const r = ing([row(4039001, 900, "Selesai Timbang"), row(4039001, 900, "Close"), row(4039002, 5, "Close")]);
    expect(r.vouchers.map((x) => [x.k, x.qty, x.vs])).toEqual([["4039001", 900, "Close"], ["4039002", 5, "Close"]]); expect(r.collapsed).toBe(1);
  });
  it("Close lama tidak ditimpa baris belum-Close yang lebih bawah", () => {
    const r = ing([row(4039001, 900, "Close"), row(4039001, 950, "Selesai Timbang")]);
    expect(r.vouchers).toHaveLength(1); expect(r.vouchers[0]).toMatchObject({ qty: 900, vs: "Close" });
  });
  it("dua Close dengan qty berbeda: dipakai yang bawah + peringatan", () => {
    const r = ing([row(4039001, 900, "Close"), row(4039001, 950, "Close")]);
    expect(r.vouchers[0].qty).toBe(950); expect(r.issues.some((i) => /Close muncul dua kali/.test(i.t))).toBe(true);
  });
  it("tanpa kolom Status Voucher tetap jalan (yang bawah menang)", () => {
    const rows = [{ ...row(4039001, 1, ""), }, { ...row(4039001, 2, "") }].map(({ "Status Voucher": _s, ...r }) => r);
    const r = ing(rows); expect(r.vouchers).toHaveLength(1); expect(r.vouchers[0].qty).toBe(2);
  });
});
