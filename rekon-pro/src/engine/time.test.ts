import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inferDateOrder, vtk } from "./ts-engine";

interface Vec { t: string; order: "mdy" | "dmy"; key: number }
const vectors: Vec[] = JSON.parse(readFileSync(new URL("../../fixtures/time-vectors.json", import.meta.url), "utf8"));

describe("vtk: vektor waktu (dihitung independen dengan Python, dipakai juga oleh Rust)", () => {
  it("ada cukup vektor", () => expect(vectors.length).toBeGreaterThan(30));
  for (const v of vectors) it(`${JSON.stringify(v.t)} [${v.order}]`, () => expect(vtk(v.t, v.order)).toBe(v.key));
});

describe("inferDateOrder", () => {
  it("tanpa tanggal bergaris miring → none", () => expect(inferDateOrder(["2026-12-07 08:00", "", null]).state).toBe("none"));
  it("angka pertama > 12 → hari/bulan terbukti", () => expect(inferDateOrder(["20/11/2026 08:00", "03/12/2026 09:00"])).toEqual({ order: "dmy", state: "clear" }));
  it("angka kedua > 12 → bulan/hari terbukti", () => expect(inferDateOrder(["11/20/2026 08:00", "03/12/2026 09:00"])).toEqual({ order: "mdy", state: "clear" }));
  it("semua ≤ 12 → ambigu, default bulan/hari", () => expect(inferDateOrder(["03/12/2026 08:00"])).toEqual({ order: "mdy", state: "ambiguous" }));
  it("bukti bertentangan → mixed", () => expect(inferDateOrder(["20/11/2026 08:00", "11/20/2026 08:00"]).state).toBe("mixed"));
  it("ISO dan nomor seri tidak dihitung", () => expect(inferDateOrder(["2026-12-07 08:00", "46363.3"]).state).toBe("none"));
});
