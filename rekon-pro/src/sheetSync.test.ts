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
