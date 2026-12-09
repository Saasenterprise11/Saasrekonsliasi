import { describe, expect, it } from "vitest";
import { diagnose } from "./diagnose";
import { tsEngine } from "./engine/ts-engine";
import type { Photo, Voucher } from "./engine/types";

const V = (a: number, b: number, qty = 100, vs = "Close"): Voucher[] => Array.from({ length: b - a + 1 }, (_, i) => ({ k: String(a + i), tgl: "2026-10-19", sh: "2", gr: "A", item: "PIPA", mc: "", lo: "L", pic: "", qty, vs }));
const P = (a: number, b: number, mul = 1): Photo[] => Array.from({ length: b - a + 1 }, (_, i) => ({ n: String(a + i), c: Math.round(100 * mul), t: "2026-10-19 20:00" }));
const run = (v: Voucher[], p: Photo[]) => { const rows = tsEngine.reconcile({ vouchers: v, photos: p, mode: "newest" }).rows; return diagnose({ vouchers: v, photos: p, rows }); };
const titles = (i: { t: string }[]) => i.map((x) => x.t).join(" | ");

describe("diagnose", () => {
  it("data sehat: tidak ada temuan", () => expect(run(V(4039123, 4039217), P(4039123, 4039217))).toEqual([]));
  it("rekap berhenti sebelum voucher: sebab jelas + nomor", () => {
    const r = run(V(4039123, 4039217), P(4033968, 4034062));
    expect(r[0].lv).toBe("err"); expect(r[0].t).toMatch(/belum sampai/); expect(r[0].d).toContain("4034062"); expect(r[0].d).toContain("4039123");
  });
  it("rekap mulai setelah voucher", () => {
    const r = run(V(4033968, 4034000), P(4039123, 4039217)); expect(r[0].t).toMatch(/tidak memuat data lama/);
  });
  it("rentang bertemu tapi tidak ada nomor sama", () => {
    const ph = [...P(4039123, 4039130)].map((p, i) => ({ ...p, n: String(4039123 + i * 100) }));
    // nomor foto di rentang voucher tetapi tidak satu pun sama (kelipatan 100 di luar voucher berurutan)
    const r = run(V(4039124, 4039130), ph.filter((p) => !V(4039124, 4039130).some((v) => v.k === p.n)).concat([{ n: "4039200", c: 1, t: "" }]));
    expect(r.some((x) => /tidak ada nomor yang sama|belum sampai|tidak memuat/.test(x.t))).toBe(true);
  });
  it("cakupan sebagian: persentase + contoh nomor tanpa foto", () => {
    const r = run(V(4039123, 4039222), P(4039123, 4039152)); // 30 dari 100
    expect(r[0].lv).toBe("warn"); expect(r[0].t).toMatch(/30%/); expect(r[0].d).toContain("4039153");
  });
  it("selisih sistematis: count selalu setengah qty", () => {
    const r = run(V(4039123, 4039217), P(4039123, 4039217, 0.5)); expect(titles(r)).toMatch(/Selisih sistematis.*0,50/);
  });
  it("selisih acak kecil tidak dianggap sistematis", () => {
    const v = V(4039123, 4039217); const p = P(4039123, 4039217).map((x, i) => (i % 10 === 0 ? { ...x, c: 90 } : x));
    expect(titles(run(v, p))).not.toMatch(/sistematis/);
  });
  it("voucher belum Close dan qty 0 dilaporkan", () => {
    const v = [...V(4039123, 4039130), { ...V(4039131, 4039131, 0, "Selesai Timbang")[0] }];
    const t = titles(run(v, P(4039123, 4039131))); expect(t).toMatch(/belum Close/); expect(t).toMatch(/qty 0/);
  });
  it("tanpa nama foto terbaca: error", () => {
    const r = run(V(4039123, 4039125), [{ n: "foto", c: 1, t: "" }]); expect(r[0].t).toMatch(/Tidak ada nomor foto/);
  });
  it("cepat pada data besar (50.000 voucher)", () => {
    const v = V(4000000, 4049999), p = P(4000000, 4049999); const rows = tsEngine.reconcile({ vouchers: v, photos: p, mode: "newest" }).rows;
    const a = performance.now(); diagnose({ vouchers: v, photos: p, rows }); expect(performance.now() - a).toBeLessThan(500);
  });
});
