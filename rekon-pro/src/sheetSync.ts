/**
 * Sumber rekap foto dari Google Sheet: baca link, bentuk URL CSV, urai CSV.
 * Fungsi murni (tanpa DOM) supaya mudah diuji.
 */
import type { Row0 } from "./ingest";

export interface SheetRef { kind: "d" | "pub"; id: string; gid?: string }

/** Terima link Sheet (edit/pub) atau ID mentah; null bila tidak dikenali. */
export function parseSheetUrl(input: string): SheetRef | null {
  const s = input.trim();
  if (!s) return null;
  const gid = /[#?&]gid=(\d+)/.exec(s)?.[1];
  const pub = /\/spreadsheets\/d\/e\/([\w-]+)/.exec(s);
  if (pub) return { kind: "pub", id: pub[1], gid };
  const d = /\/spreadsheets\/d\/([\w-]{20,})/.exec(s);
  if (d) return { kind: "d", id: d[1], gid };
  if (/^[\w-]{25,}$/.test(s)) return { kind: "d", id: s };
  return null;
}

/** URL CSV. Tab REKAP dipakai bila link tidak menyebut gid. `bust` mencegah cache. */
export function sheetCsvUrl(ref: SheetRef, bust = Date.now()): string {
  if (ref.kind === "pub") {
    return `https://docs.google.com/spreadsheets/d/e/${ref.id}/pub?output=csv${ref.gid ? `&gid=${ref.gid}` : ""}&_=${bust}`;
  }
  const tab = ref.gid ? `gid=${ref.gid}` : "sheet=REKAP";
  return `https://docs.google.com/spreadsheets/d/${ref.id}/gviz/tq?tqx=out:csv&${tab}&_=${bust}`;
}

/** Jalur cadangan: endpoint ekspor CSV (tab pertama bila link tanpa gid). Tidak untuk link "publikasi web". */
export function sheetExportUrl(ref: SheetRef, bust = Date.now()): string | null {
  if (ref.kind !== "d") return null;
  return `https://docs.google.com/spreadsheets/d/${ref.id}/export?format=csv&gid=${ref.gid ?? "0"}&_=${bust}`;
}

export type SyncFailure = "SHARE" | "NOTFOUND" | "OFFLINE" | "EMPTY" | "PIN" | "API";
export const SYNC_MESSAGES: Record<SyncFailure, string> = {
  SHARE: "Sheet belum bisa dibaca. Buka Sheet → Bagikan → Akses umum → \"Siapa saja yang memiliki link\" → Pelihat, lalu coba lagi.",
  NOTFOUND: "Sheet tidak ditemukan. Periksa kembali link yang ditempel.",
  OFFLINE: "Tidak ada koneksi internet. Data sebelumnya tetap dipakai.",
  PIN: "PIN ditolak atau belum diisi. Isi PIN aplikasi (tab PIN di spreadsheet database).",
  API: "Apps Script tidak menjawab. Periksa link /exec (Deploy → Akses: Siapa saja) lalu coba lagi.",
  EMPTY: "Sheet terbaca tetapi tidak ada data. Pastikan tab REKAP berisi baris data dengan judul kolom di baris pertama.",
};

/** CSV (kutip ganda, koma/baris baru di dalam kutip) → matriks teks. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) out.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) out.push(row);
  return out;
}

/** Baris pertama = judul kolom → objek per baris (sama seperti hasil pembaca Excel). */
/** Link web app Apps Script (…/macros/s/…/exec), sumber seperti menu Clearing di App Reporting. */
export const isAppsScriptUrl = (s: string) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/i.test(String(s).trim());

export function csvToRows(text: string): Row0[] { return matrixToRows(parseCsv(text)); }
/** Matriks (baris pertama = judul kolom) → baris berkunci judul; kolom tanpa judul diberi nama kolomN. */
export function matrixToRows(m: string[][]): Row0[] {
  if (m.length < 2) return [];
  const head = m[0].map((h) => h.trim());
  return m.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h || `kolom${i + 1}`, r[i] ?? ""])));
}

/** Respons HTML (halaman login/error) berarti Sheet tidak dibagikan dengan benar. */
export const looksLikeHtml = (t: string) => /^\s*<(!doctype|html|head|body)/i.test(t);


/**
 * URL gviz untuk potongan baris (ekor Sheet) tanpa judul kolom. Tipe kolom dinilai dari potongan ini,
 * sehingga nama bercap waktu (mayoritas di ekor) ikut terbaca walau di seluruh kolom mereka minoritas.
 */
export function tailCsvUrl(ref: SheetRef, startRow: number, endRow: number, bust = Date.now()): string | null {
  if (ref.kind !== "d") return null;
  const tab = ref.gid ? `gid=${ref.gid}` : "sheet=REKAP";
  return `https://docs.google.com/spreadsheets/d/${ref.id}/gviz/tq?tqx=out:csv&${tab}&range=A${startRow}:C${endRow}&headers=0&_=${bust}`;
}

/** Posisi baris (nomor baris Sheet) pertama yang Total Count-nya ada tetapi Nama Foto kosong; -1 bila tidak ada. */
export function firstBlankNameRow(rows: Row0[]): number {
  if (!rows.length) return -1;
  const [a, b] = nameCountKeys(rows[0]);
  const i = rows.findIndex((r) => String(r[a] ?? "").trim() === "" && String(r[b] ?? "").trim() !== "");
  return i < 0 ? -1 : i + 2; // baris 1 = judul
}

export function nameCountKeys(r0: Row0): [string, string, string] {
  const k = Object.keys(r0);
  return [k.find((x) => /nama/i.test(x)) ?? k[0], k.find((x) => /count/i.test(x)) ?? k[1], k.find((x) => /tanggal|waktu/i.test(x)) ?? k[2]];
}

/** Tambahkan baris dari ekor (kolom A:C) yang namanya belum ada di data utama. */
export function mergeTail(main: Row0[], tailCsv: string): { rows: Row0[]; recovered: number } {
  if (!main.length || looksLikeHtml(tailCsv)) return { rows: main, recovered: 0 };
  const [a, b, c] = nameCountKeys(main[0]);
  const seen = new Set(main.map((r) => String(r[a] ?? "").trim()));
  const added: Row0[] = [];
  for (const r of parseCsv(tailCsv)) {
    const n = (r[0] ?? "").trim();
    if (!n || seen.has(n)) continue;
    seen.add(n);
    added.push({ [a]: n, [b]: r[1] ?? "", [c]: r[2] ?? "" } as Row0);
  }
  return { rows: main.concat(added), recovered: added.length };
}

/** Total foto menurut ringkasan di sheet ("Total Foto" lalu angkanya di sel sebelahnya, mis. 19.306); 0 bila tidak ada. */
export function sheetTotal(rows: Row0[]): number {
  for (const r of rows.slice(0, 15)) {
    const v = Object.values(r).map((x) => String(x ?? "").trim());
    const i = v.findIndex((x) => /^total foto$/i.test(x));
    if (i >= 0) { const n = /^\d[\d.,\s]*$/.test(v[i + 1] ?? "") ? Number(v[i + 1].replace(/[.,\s]/g, "")) : 0; if (n > 0) return n; }
  }
  return 0;
}
