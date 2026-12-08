/** Kasus tulisan tangan (jawaban ditetapkan manusia, bukan hasil mesin). Dipakai juga oleh tes Rust. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { photoKey, tsEngine, vkey } from "./ts-engine";

interface Case { name: string; mode: "newest" | "last" | "max"; vouchers: never[]; photos: never[]; expect: { no: string; st: string; cnt: number | null; n: number }[]; bad: string[] }
const cases: Case[] = JSON.parse(readFileSync(new URL("../../fixtures/v5-cases.json", import.meta.url), "utf8"));

describe("kasus v5 (tulisan tangan)", () => {
  for (const c of cases) it(c.name, () => {
    const out = tsEngine.reconcile({ vouchers: c.vouchers, photos: c.photos, mode: c.mode });
    expect(out.rows.filter((r) => r.st !== "or").map((r) => ({ no: r.no, st: r.st, cnt: r.cnt, n: r.n }))).toEqual(c.expect);
    expect(out.bad).toEqual(c.bad);
  });
});

describe("kunci nomor voucher", () => {
  it("voucher WMS tetap ketat seperti v4", () => { expect(vkey("V4033996")).toBeNull(); expect(vkey("4033996(1)")).toBe("4033996"); });
  it("nama foto toleran", () => {
    expect(photoKey("IMG_4033996.jpg")).toBeNull(); // aturan: hanya 7 angka dari depan
    expect(photoKey("foto")).toBeNull();
    expect(photoKey("123")).toBeNull();
    expect(photoKey("A4033996B4033997")).toBeNull();
    expect(photoKey("40339961")).toBe("4033996"); // jalur v4 (diawali angka) tidak berubah
  });
});
