import { describe, expect, it } from "vitest";
import { dataScore, qualityIssues } from "./quality";
import type { Row } from "./engine/types";
const R = (o: Partial<Row>): Row => ({ no: "4000001", tgl: "", sh: "1", gr: "A", item: "", mc: "", lo: "", pic: "", qty: 100, n: 1, cnt: 100, ft: "", fn: "", dup: "", d: 0, st: "ok", ...o } as Row);
describe("qualityIssues", () => {
  it("bersih → tanpa peringatan, skor 100", () => { expect(qualityIssues([R({})])).toEqual([]); expect(dataScore([R({})])).toBe(100); });
  it("count 0 padahal Qty > 0", () => { expect(qualityIssues([R({ cnt: 0, d: -100, st: "wl" })])[0].t).toMatch(/count foto 0/); });
  it("foto ganda berbeda + berubah status", () => {
    const i = qualityIssues([R({ n: 2, dup: "90 / 100", cnt: 90, d: -10, st: "wl" })]);
    expect(i[0].t).toMatch(/count berbeda/); expect(i[0].d).toMatch(/1 di antaranya/);
  });
  it("foto ganda sama count tidak dianggap konflik", () => { expect(qualityIssues([R({ n: 2, dup: "100 / 100" })])).toEqual([]); });
  it("selisih ekstrem", () => { expect(qualityIssues([R({ cnt: 400, d: 300, st: "cl" })])[0].t).toMatch(/ekstrem/); });
  it("abaikan foto tanpa voucher", () => { expect(qualityIssues([R({ st: "or", cnt: 0, qty: null })])).toEqual([]); });
  it("skor turun", () => { expect(dataScore([R({}), R({ no: "4000002", cnt: 0, d: -100, st: "wl" })])).toBe(50); });
});
