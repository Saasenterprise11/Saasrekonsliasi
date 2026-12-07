/**
 * Tes properti: invarian yang harus berlaku untuk SEMUA masukan acak, bukan hanya contoh pilihan.
 * Bila ada yang gagal, fast-check menyusutkan masukan ke contoh terkecil yang membuktikan kegagalan.
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { tsEngine, vtk } from "./ts-engine";
import type { Photo, Voucher } from "./types";

const voucher = (k: number, qty: number): Voucher => ({ k: String(4000000 + k), tgl: "2026-12-07", sh: "1", gr: "A", item: "PIPA", mc: "", lo: "L" + k, pic: "", qty });
const vouchersArb = fc.uniqueArray(fc.integer({ min: 0, max: 60 }), { minLength: 1, maxLength: 25 })
  .chain((ks) => fc.array(fc.integer({ min: 1, max: 5000 }), { minLength: ks.length, maxLength: ks.length }).map((qs) => ks.map((k, i) => voucher(k, qs[i]))));
const isoTime = fc.date({ min: new Date("2026-01-01"), max: new Date("2026-12-31"), noInvalidDate: true }).map((d) => d.toISOString().slice(0, 19).replace("T", " "));
const photosArb = fc.array(
  fc.record({ k: fc.integer({ min: -3, max: 66 }), suffix: fc.constantFrom("", "(1)", "(2)"), c: fc.option(fc.integer({ min: 0, max: 6000 }), { nil: null }), t: isoTime }),
  { maxLength: 60 },
).map((a): Photo[] => a.map((x) => ({ n: String(4000000 + x.k) + x.suffix, c: x.c, t: x.t })));
const run = (vouchers: Voucher[], photos: Photo[], mode: "last" | "max" = "last") => tsEngine.reconcile({ vouchers, photos, mode });
const shuffle = <T,>(a: T[], seed: number) => a.map((x, i) => [x, Math.sin(seed * 9301 + i * 49297)] as const).sort((p, q) => p[1] - q[1]).map((p) => p[0]);

describe("invarian rekonsiliasi (acak)", () => {
  it("tiap voucher menghasilkan tepat satu baris dengan status yang sah", () => {
    fc.assert(fc.property(vouchersArb, photosArb, (vs, ps) => {
      const out = run(vs, ps);
      const own = out.rows.filter((r) => r.st !== "or");
      expect(own.length).toBe(vs.length);
      expect(new Set(own.map((r) => r.no))).toEqual(new Set(vs.map((v) => v.k)));
      for (const r of own) expect(["no", "ocr", "cl", "wl", "ok"]).toContain(r.st);
    }), { numRuns: 300 });
  });

  it("status konsisten dengan selisih = count − qty", () => {
    fc.assert(fc.property(vouchersArb, photosArb, (vs, ps) => {
      for (const r of run(vs, ps).rows.filter((x) => x.st !== "or")) {
        if (r.n === 0) { expect(r.st).toBe("no"); expect(r.cnt).toBeNull(); }
        else if (r.cnt == null) { expect(r.st).toBe("ocr"); expect(r.d).toBeNull(); }
        else {
          expect(r.d).toBe(r.cnt - (r.qty as number));
          expect(r.st).toBe((r.d as number) === 0 ? "ok" : (r.d as number) > 0 ? "cl" : "wl");
        }
      }
    }), { numRuns: 300 });
  });

  it("foto tanpa voucher hanya muncul bila nomornya di dalam rentang voucher", () => {
    fc.assert(fc.property(vouchersArb, photosArb, (vs, ps) => {
      const nums = vs.map((v) => +v.k), lo = Math.min(...nums), hi = Math.max(...nums), have = new Set(vs.map((v) => v.k));
      for (const r of run(vs, ps).rows.filter((x) => x.st === "or")) {
        expect(+r.no).toBeGreaterThanOrEqual(lo); expect(+r.no).toBeLessThanOrEqual(hi); expect(have.has(r.no)).toBe(false);
      }
    }), { numRuns: 300 });
  });

  it("hasil tidak bergantung pada urutan baris foto (waktu berbeda-beda: mode terakhir)", () => {
    fc.assert(fc.property(vouchersArb, photosArb, fc.integer(), (vs, ps, seed) => {
      // waktu dibuat unik agar "terakhir" tidak seri; seri sengaja bergantung urutan (perilaku v4)
      const uniq = ps.map((p, i) => ({ ...p, t: p.t.slice(0, 16) + ":" + String(i % 60).padStart(2, "0") })).filter((p, i, a) => a.findIndex((q) => q.t === p.t) === i);
      const pick = (o: ReturnType<typeof run>) => o.rows.map((r) => [r.no, r.st, r.cnt, r.d]);
      expect(pick(run(vs, shuffle(uniq, seed)))).toEqual(pick(run(vs, uniq)));
    }), { numRuns: 200 });
  });

  it("mode terbesar: hasil tidak bergantung pada urutan baris foto", () => {
    fc.assert(fc.property(vouchersArb, photosArb, fc.integer(), (vs, ps, seed) => {
      const pick = (o: ReturnType<typeof run>) => o.rows.map((r) => [r.no, r.st, r.cnt, r.d]);
      expect(pick(run(vs, shuffle(ps, seed), "max"))).toEqual(pick(run(vs, ps, "max")));
    }), { numRuns: 200 });
  });

  it("idempoten: dua kali hitung menghasilkan keluaran yang sama persis", () => {
    fc.assert(fc.property(vouchersArb, photosArb, (vs, ps) => { expect(run(vs, ps)).toEqual(run(vs, ps)); }), { numRuns: 100 });
  });
});

describe("vtk (acak)", () => {
  const dt = fc.date({ min: new Date("2000-01-01"), max: new Date("2099-12-31"), noInvalidDate: true });
  it("urutan waktu terjaga: ISO, bulan/hari, hari/bulan memberi urutan yang sama", () => {
    fc.assert(fc.property(dt, dt, (a, b) => {
      const iso = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
      const mdy = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}/${d.getUTCFullYear()} ${iso(d).slice(11)}`;
      const dmy = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()} ${iso(d).slice(11)}`;
      expect(vtk(mdy(a), "mdy")).toBe(vtk(iso(a)));
      expect(vtk(dmy(a), "dmy")).toBe(vtk(iso(a)));
      expect(Math.sign(vtk(iso(a)) - vtk(iso(b)))).toBe(Math.sign(Math.floor(a.getTime() / 1000) - Math.floor(b.getTime() / 1000)));
    }), { numRuns: 500 });
  });
  it("tidak pernah melempar galat untuk teks apa pun", () => {
    fc.assert(fc.property(fc.string(), (s) => { const k = vtk(s); expect(Number.isFinite(k)).toBe(true); expect(k).toBeGreaterThanOrEqual(0); }), { numRuns: 1000 });
  });
});
