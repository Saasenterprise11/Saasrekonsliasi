import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { tsEngine, vkey, vpc, vtk } from "./ts-engine";
import type { RawPhoto, RawVoucher, Voucher } from "./types";

interface ParityCase {
  name: string;
  mode: "last" | "max";
  vouchers: RawVoucher[];
  photos: RawPhoto[];
  expected: {
    prepared: { vouchers: Voucher[]; skipped: number };
    photos: { photos: unknown[]; no_count: number };
    rows: unknown[];
    bad: string[];
    out_of_range: number;
    issues: unknown[];
  };
}

describe("fungsi dasar", () => {
  it("vkey mengikuti dokumentasi", () => {
    expect(vkey("4033996")).toBe("4033996");
    expect(vkey("4033996(1)")).toBe("4033996");
    expect(vkey("23323 54")).toBe("2332354");
    expect(vkey("ABC123")).toBeNull();
    expect(vkey("12345")).toBeNull();
  });
  it("vpc membersihkan pemisah ribuan", () => {
    expect(vpc("1.234")).toBe(1234);
    expect(vpc(" 1 234 ")).toBe(1234);
    expect(vpc(12.5)).toBe(13);
    expect(vpc("abc")).toBeNull();
    expect(vpc(null)).toBeNull();
  });
  it("vtk membaca bulan/hari/tahun", () => {
    expect(vtk("11/20/2026 08:05")).toBe(20261120 * 10000 + 805);
    expect(vtk("")).toBe(0);
  });
});

describe("paritas dengan kode asli v4", () => {
  const cases: ParityCase[] = JSON.parse(
    readFileSync(new URL("../../fixtures/parity.json", import.meta.url), "utf8"),
  );

  it("fixture tersedia", () => {
    expect(cases.length).toBeGreaterThanOrEqual(30);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s", (_n, c) => {
    const pv = tsEngine.prepareVouchers(c.vouchers);
    expect(pv).toEqual(c.expected.prepared);
    const pp = tsEngine.preparePhotos(c.photos);
    expect(pp).toEqual(c.expected.photos);
    const out = tsEngine.reconcile({ vouchers: pv.vouchers, photos: pp.photos, mode: c.mode });
    expect(out.rows).toEqual(c.expected.rows);
    expect(out.bad).toEqual(c.expected.bad);
    expect(out.out_of_range).toBe(c.expected.out_of_range);
    expect(out.issues).toEqual(c.expected.issues);
  });
});
