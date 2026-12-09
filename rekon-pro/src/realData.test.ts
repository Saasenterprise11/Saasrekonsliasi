/** Data nyata 08/12/2026: 95 voucher WMS (Shift 1, Grup B) vs rekap foto asli (kolom nama campur angka/teks, "(1)", REV, salah ketik, label rak). */
import { describe, expect, it } from "vitest";
import data from "../fixtures/real-0812.json";
import { ingestPhotoRows, ingestVouchers } from "./ingest";
import { csvToRows } from "./sheetSync";
import { tsEngine } from "./engine/ts-engine";
import { kpis, tableRows, needsFollowUp } from "./domain";

const vs = ingestVouchers(data.vouchers.map((v) => ({ "No Voucher": v.no, "Tgl Voucher": "2026-12-08", Shift: 1, Group: "B", "Nama Item": "PIPA", Qty: v.qty, "No Lori": "L1", "Petugas Timbang": "X" })) as never, tsEngine).vouchers;
const ph = ingestPhotoRows(csvToRows(data.photoCsv), tsEngine);
const out = tsEngine.reconcile({ vouchers: vs, photos: ph.photos, mode: "newest", date_order: "auto" });
const by = Object.fromEntries(out.rows.map((r) => [r.no, r]));
const me = { role: "spv", group: "", name: "t" } as never;
const F = { dt: "all", gr: "all", sh: "all", st: "all", item: "", q: "", sk: "no", sd: 1 } as never;

describe("rekonsiliasi data nyata 08/12", () => {
  it("95 voucher terbaca, foto terbaca", () => { expect(vs.length).toBe(95); expect(ph.ok).toBe(true); });
  it("94 sesuai, 1 selisih (4051682: WMS 524, foto koreksi REV 525)", () => {
    const vr = out.rows.filter((r) => r.st !== "or");
    expect(vr.length).toBe(95);
    expect(vr.filter((r) => r.st === "ok").length).toBe(94);
    expect(by["4051682"].cnt).toBe(525);
    expect(by["4051682"].st).not.toBe("ok");
  });
  it("foto ganda sama count tidak jadi selisih; nama (1)/REV terbaca 7 angka depan", () => {
    expect(by["4051680"].st).toBe("ok");
    expect(by["4051682"].n).toBeGreaterThanOrEqual(5);
  });
  it("foto yang tidak ada di laporan (nomor dalam rentang) = foto tanpa voucher, tidak ikut tindak lanjut; nama tidak valid diabaikan", () => {
    const orph = out.rows.filter((r) => r.st === "or").map((r) => r.no);
    expect(orph).toEqual(expect.arrayContaining(["4051732", "4051753"]));
    expect(orph).not.toContain("4056182"); // di luar rentang voucher
    expect(by["4051682"].n).toBeGreaterThanOrEqual(5);
    expect(out.rows.filter((r) => needsFollowUp(r, {})).every((r) => r.st !== "or")).toBe(true);
    expect(tableRows(out.rows, me, F, {}).some((r) => r.st === "or")).toBe(false);
  });
  it("KPI: total voucher 95, 94 sesuai", () => {
    const k = kpis(out.rows, me, F, {});
    expect(k.total).toBe(95); expect(k.ok).toBe(94); expect(k.followUp).toBe(1);
  });
});
