/**
 * Struktur tab REKAP dan laporan WMS yang asli (ditiru dengan angka sintetis):
 * blok RINGKASAN di kolom F:G, kolom tanpa judul, tanggal hari/bulan/tahun, nomor ganda "(1)",
 * serta kolom PIC Buat / Petugas Timbang pada ekspor WMS.
 */
import { describe, expect, it } from "vitest";
import { ingestPhotoRows, ingestVouchers } from "./ingest";
import { csvToRows } from "./sheetSync";
import { tsEngine } from "./engine/ts-engine";

const REKAP = [
  'Nama Foto,Total Count,Tanggal Foto,Folder,,RINGKASAN,',
  ',,,,,Total Foto,"19.220"',
  ',,,,,Total Count,"3.622.429"',
  ',,,,,Foto GAGAL (OCR),98',
  ',,,,,Rata-rata Count/Foto,"189,4"',
  '4033996(1),800,10/01/2026 04:38,,,10/01/2026,4:38',
  '4033996,713,10/01/2026 04:17,,,10/01/2026,4:17',
  '4033997,60,19/10/2026 04:08,,,19/10/2026,4:08',
  '4033998,,19/10/2026 04:09,,,19/10/2026,4:09',
].join("\n");

const voucher = (no: number, qty: number) => ({ "No Voucher": no, "Tgl Voucher": "2026-10-19", Shift: 2, Group: "A", "Nama Item": "PIPA X", Qty: qty, "No Lori": "L1", Mesin: "PPL09", "PIC Buat": "produksi_la", "PIC QA": "qa_la", "Petugas Timbang": "Wirja" });

describe("tab REKAP asli", () => {
  const photos = ingestPhotoRows(csvToRows(REKAP), tsEngine);
  it("blok RINGKASAN di samping tidak dianggap foto", () => {
    expect(photos.ok).toBe(true);
    expect(photos.photos.map((p) => p.n)).toEqual(["4033996(1)", "4033996", "4033997", "4033998"]);
  });
  it("foto terbaru menang (800 pukul 04:38, bukan 713 pukul 04:17)", () => {
    const vs = ingestVouchers([voucher(4033996, 800), voucher(4033997, 60), voucher(4033998, 5)] as never, tsEngine).vouchers;
    const rows = tsEngine.reconcile({ vouchers: vs, photos: photos.photos, mode: "newest", date_order: "auto" }).rows;
    expect(rows.map((r) => [r.no, r.st, r.cnt])).toEqual([["4033996", "ok", 800], ["4033997", "ok", 60], ["4033998", "ocr", null]]);
  });
  it("19/10/2026 membuktikan format hari/bulan/tahun, sehingga 10/01/2026 = 1 Oktober", () => {
    const vs = ingestVouchers([voucher(4033996, 800)] as never, tsEngine).vouchers;
    const o = tsEngine.reconcile({ vouchers: vs, photos: photos.photos, mode: "newest", date_order: "auto" });
    expect(o.issues.some((i) => /Format tanggal foto/.test(i.t))).toBe(false);
  });
});

describe("laporan WMS asli", () => {
  it("PIC timbang = Petugas Timbang, bukan PIC Buat", () => {
    const [v] = ingestVouchers([voucher(4039217, 900)] as never, tsEngine).vouchers;
    expect(v.pic).toBe("Wirja");
  });
  it("tanpa kolom Petugas Timbang, jatuh ke kolom PIC pertama", () => {
    const row = { ...voucher(4039217, 900) } as Record<string, unknown>; delete row["Petugas Timbang"];
    expect(ingestVouchers([row] as never, tsEngine).vouchers[0].pic).toBe("produksi_la");
  });
});
