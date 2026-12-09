import { describe, expect, it } from "vitest";
import { csvToRows, looksLikeHtml, parseCsv, parseSheetUrl, sheetCsvUrl, sheetExportUrl } from "./sheetSync";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abc";

describe("parseSheetUrl", () => {
  it("link edit dengan gid", () => {
    expect(parseSheetUrl(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=123`)).toEqual({ kind: "d", id: ID, gid: "123" });
  });
  it("link publikasi web", () => {
    expect(parseSheetUrl("https://docs.google.com/spreadsheets/d/e/2PACX-1vABC_def/pubhtml")).toEqual({ kind: "pub", id: "2PACX-1vABC_def", gid: undefined });
  });
  it("ID mentah dan input tidak valid", () => {
    expect(parseSheetUrl(ID)?.id).toBe(ID);
    expect(parseSheetUrl("halo")).toBeNull();
    expect(parseSheetUrl("")).toBeNull();
  });
});

describe("sheetCsvUrl", () => {
  it("tab REKAP bila tanpa gid, gid bila ada", () => {
    expect(sheetCsvUrl({ kind: "d", id: ID }, 1)).toContain("sheet=REKAP");
    expect(sheetCsvUrl({ kind: "d", id: ID, gid: "7" }, 1)).toContain("gid=7");
    expect(sheetCsvUrl({ kind: "pub", id: "X" }, 1)).toContain("/d/e/X/pub?output=csv");
  });
});

describe("CSV", () => {
  it("kutip, koma dan baris baru di dalam sel", () => {
    expect(parseCsv('"a","b,c","d""e"\r\n1,"x\ny",3\n')).toEqual([["a", "b,c", 'd"e'], ["1", "x\ny", "3"]]);
  });
  it("baris kosong diabaikan, BOM dibuang", () => {
    expect(parseCsv("\uFEFFa,b\n\n,\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("csvToRows memakai baris pertama sebagai judul", () => {
    const r = csvToRows('"Nama Foto","Total Count","Tanggal Foto"\n"4033996","12","2026-12-07 08:00"\n');
    expect(r).toEqual([{ "Nama Foto": "4033996", "Total Count": "12", "Tanggal Foto": "2026-12-07 08:00" }]);
  });
  it("hanya judul → kosong", () => { expect(csvToRows("a,b\n")).toEqual([]); });
  it("deteksi HTML", () => {
    expect(looksLikeHtml("<!DOCTYPE html><html>")).toBe(true);
    expect(looksLikeHtml('"Nama Foto","Total Count"')).toBe(false);
  });
});

describe("sheetExportUrl", () => {
  it("cadangan untuk link biasa, tidak untuk link publikasi", () => {
    expect(sheetExportUrl({ kind: "d", id: ID }, 1)).toContain("/export?format=csv&gid=0");
    expect(sheetExportUrl({ kind: "d", id: ID, gid: "9" }, 1)).toContain("gid=9");
    expect(sheetExportUrl({ kind: "pub", id: "X" }, 1)).toBeNull();
  });
});

describe("urutan jalur penarikan", () => {
  it("link dengan gid memakai ekspor CSV mentah lebih dulu (gviz memaksa satu tipe per kolom)", async () => {
    const { parseSheetUrl, sheetExportUrl, sheetCsvUrl } = await import("./sheetSync");
    const ref = parseSheetUrl("https://docs.google.com/spreadsheets/d/1HUO0bYa-ClVROP8aAsl58tnRvL9mHCGENUQD4sV3yD4/edit#gid=830982428")!;
    expect(ref.gid).toBe("830982428");
    expect(sheetExportUrl(ref)).toContain("export?format=csv&gid=830982428");
    expect(sheetCsvUrl(ref)).toContain("gviz");
  });
});

describe("migrateSheetUrl", () => {
  it("menambah gid pada link bawaan lama, tidak menyentuh link lain", async () => {
    const { migrateSheetUrl, DEFAULT_SHEET_URL } = await import("./state");
    const old = "https://docs.google.com/spreadsheets/d/1HUO0bYa-ClVROP8aAsl58tnRvL9mHCGENUQD4sV3yD4/edit";
    expect(migrateSheetUrl(old)).toBe(DEFAULT_SHEET_URL);
    expect(migrateSheetUrl(undefined)).toBe(DEFAULT_SHEET_URL);
    expect(migrateSheetUrl("")).toBe("");
    const other = "https://docs.google.com/spreadsheets/d/AAAAAAAAAAAAAAAAAAAAAAAAAAAA/edit";
    expect(migrateSheetUrl(other)).toBe(other);
  });
});

describe("ekor Sheet: pulihkan nama bercap waktu yang dikosongkan gviz", () => {
  it("firstBlankNameRow dan tailCsvUrl", async () => {
    const { firstBlankNameRow, tailCsvUrl, parseSheetUrl, csvToRows } = await import("./sheetSync");
    const main = csvToRows('Nama Foto,Total Count,Tanggal Foto\n4000001,10,01/11/2026 8:00\n4000002,11,01/11/2026 8:01\n,170,08/12/2026 2:45\n4051550,0,07/12/2026 23:44\n');
    expect(firstBlankNameRow(main)).toBe(4); // baris Sheet ke-4 (judul = 1)
    const ref = parseSheetUrl("https://docs.google.com/spreadsheets/d/1HUO0bYa-ClVROP8aAsl58tnRvL9mHCGENUQD4sV3yD4/edit#gid=830982428")!;
    const u = tailCsvUrl(ref, 4, 300)!;
    expect(u).toContain("gviz/tq?tqx=out:csv&gid=830982428&range=A4:C300&headers=0");
  });
  it("mergeTail menambah nama baru tanpa menduplikasi", async () => {
    const { mergeTail, csvToRows } = await import("./sheetSync");
    const main = csvToRows('Nama Foto,Total Count,Tanggal Foto\n4000001,10,01/11/2026 8:00\n,170,08/12/2026 2:45\n4051550,0,07/12/2026 23:44\n');
    const tail = '4051602_2026-12-08-024545,170,08/12/2026 2:45\n4051550,0,07/12/2026 23:44\n,,\n4051601_2026-12-08-024503,60,08/12/2026 2:45\n';
    const m = mergeTail(main, tail);
    expect(m.recovered).toBe(2);
    expect(m.rows.map((r) => r["Nama Foto"]).filter(Boolean)).toEqual(["4000001", "4051550", "4051602_2026-12-08-024545", "4051601_2026-12-08-024503"]);
    expect(mergeTail(main, "<!doctype html><html>").recovered).toBe(0);
  });
});

import { sheetTotal as _st, csvToRows as _c2r } from "./sheetSync";
describe("sheetTotal", () => {
  it("membaca Total Foto dari ringkasan", () => {
    expect(_st(_c2r("Nama Foto,Total Count,Tanggal Foto,Folder,,RINGKASAN,\n,,,,,Total Foto,\"19.306\"\n,,,,,Total Count,3.647.369"))).toBe(19306);
    expect(_st(_c2r("Nama Foto,Total Count\n4033968,160"))).toBe(0);
  });
});

import { isAppsScriptUrl as _ia, matrixToRows as _m2r } from "./sheetSync";
describe("sumber Apps Script (seperti Clearing)", () => {
  it("mengenali link /exec", () => {
    expect(_ia("https://script.google.com/macros/s/AKfycbwgZmFr-t5/exec")).toBe(true);
    expect(_ia("https://docs.google.com/spreadsheets/d/abc/edit")).toBe(false);
  });
  it("hasil clearingData (headers + rows) → baris foto lengkap termasuk nama bercap waktu dan blok ringkasan", () => {
    const rows = _m2r([["Nama Foto", "Total Count", "Tanggal Foto", "Folder", "", "RINGKASAN", ""], ["4051738_2026-12-08-141009", "240", "08/12/2026 14:10", "", "", "Total Foto", "19.306"], ["4051753", "0", "08/12/2026 16:01", "", "", "", ""]]);
    expect(rows[0]["Nama Foto"]).toBe("4051738_2026-12-08-141009");
    expect(_st(rows)).toBe(19306);
    expect(rows[1]["Nama Foto"]).toBe("4051753");
  });
});
