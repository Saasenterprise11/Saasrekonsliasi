/**
 * Dari baris spreadsheet/tempelan → data valid. Mendeteksi kolom, memberi pesan
 * yang jelas, dan TIDAK mengganti data lama bila file ditolak.
 */
import type { Engine, Issue, Photo, RawPhoto, RawVoucher, Voucher } from "./engine/types";

export type Row0 = Record<string, unknown>;

const findKey = (r: Row0, re: RegExp) => Object.keys(r).find((k) => re.test(k.trim()));
const str = (x: unknown) => (x == null ? "" : String(x));

export interface VoucherResult { ok: boolean; vouchers: Voucher[]; issues: Issue[] }
export interface PhotoResult { ok: boolean; photos: Photo[]; issues: Issue[] }

const err = (t: string, d: string, fx: string): Issue => ({ lv: "err", t, d, fx });

export function ingestVouchers(js: Row0[], engine: Engine): VoucherResult {
  const fail = (i: Issue): VoucherResult => ({ ok: false, vouchers: [], issues: [i] });
  if (!js.length) return fail(err("File voucher kosong", "Tidak ada baris data di file ini. Data sebelumnya tetap dipakai.", "Pilih laporan voucher dari WMS yang berisi data."));

  const r0 = js[0];
  const K = {
    no: findKey(r0, /^no\s*voucher/i), tg: findKey(r0, /^tgl\s*voucher/i), sh: findKey(r0, /^shift/i),
    gr: findKey(r0, /^group/i), it: findKey(r0, /^nama\s*item/i), q: findKey(r0, /^qty/i),
    mc: findKey(r0, /^mesin/i), lo: findKey(r0, /^no\s*lori/i), // Ekspor WMS punya "PIC Buat" (akun pembuat), "PIC QA" dan "Petugas Timbang": yang dimaksud "PIC timbang" adalah petugas timbang.
    pic: findKey(r0, /^petugas\s*timbang/i) ?? findKey(r0, /^pic\s*timbang/i) ?? findKey(r0, /^pic/i),
  };
  const miss = [!K.no && "No Voucher", !K.q && "Qty"].filter(Boolean) as string[];
  if (miss.length) {
    return fail(err(
      "Kolom wajib tidak ditemukan: " + miss.join(", "),
      "Kolom yang terbaca: " + Object.keys(r0).slice(0, 8).join(", ") + ". Data sebelumnya tetap dipakai.",
      "Pastikan baris pertama adalah judul kolom ekspor WMS asli (No Voucher, Qty, Tgl Voucher, Shift, Group, Nama Item).",
    ));
  }

  const raw: RawVoucher[] = js.map((r) => ({
    no: r[K.no!],
    tgl: str(K.tg && r[K.tg]).slice(0, 10),
    sh: str(K.sh && r[K.sh]).trim(),
    gr: str(K.gr && r[K.gr]).trim().toUpperCase(),
    item: str(K.it && r[K.it]),
    mc: K.mc ? str(r[K.mc]) : "",
    lo: K.lo ? str(r[K.lo]) : "",
    pic: K.pic ? str(r[K.pic]).trim() : "",
    qty: r[K.q!],
  }));
  const { vouchers, skipped } = engine.prepareVouchers(raw);
  if (!vouchers.length) {
    return fail(err("Tidak ada nomor voucher yang valid", "Kolom No Voucher harus diawali 7 angka, contoh 4033996. Data sebelumnya tetap dipakai.", "Cek apakah kolom No Voucher benar atau berisi teks lain."));
  }

  const issues: Issue[] = [];
  if (skipped) issues.push({ lv: "warn", t: `${skipped} baris dilewati karena nomor voucher tidak valid`, d: "Baris tanpa 7 angka di depan nomor tidak ikut dihitung.", fx: "Cek baris kosong, baris total, atau nomor yang salah ketik di laporan." });
  const lack = ([[K.tg, "Tgl Voucher"], [K.sh, "Shift"], [K.gr, "Group"], [K.it, "Nama Item"], [K.lo, "No Lori"]] as const).filter((x) => !x[0]).map((x) => x[1]);
  if (lack.length) issues.push({ lv: "warn", t: "Kolom opsional tidak ada: " + lack.join(", "), d: "Filter terkait tidak berfungsi; Team Shift tidak melihat voucher bila Group kosong, dan lori yang tidak ada fotonya tidak bisa ditampilkan bila No Lori kosong.", fx: "Gunakan ekspor WMS yang lengkap." });
  return { ok: true, vouchers, issues };
}

function photoIssues(photos: Photo[], noCount: number): PhotoResult {
  if (!photos.length) return { ok: false, photos: [], issues: [err("Rekap foto kosong", "Tidak ada baris dengan Nama Foto yang terisi.", "Pastikan data dimulai tepat di bawah judul kolom.")] };
  const issues: Issue[] = [];
  if (noCount) issues.push({ lv: "warn", t: `${noCount} foto tanpa angka Total Count`, d: "Voucher terkait akan berstatus OCR gagal.", fx: "Isi Total Count yang kosong di rekap, lalu impor ulang." });
  return { ok: true, photos, issues };
}

export function ingestPhotoRows(js: Row0[], engine: Engine, sheetFallback = false): PhotoResult {
  if (!js.length) return { ok: false, photos: [], issues: [err("File rekap foto kosong", "Tidak ada baris data. Data sebelumnya tetap dipakai.", "Pilih file rekap yang benar (sheet REKAP).")] };
  const r0 = js[0];
  const a = findKey(r0, /nama/i), b = findKey(r0, /count/i), c = findKey(r0, /tanggal|waktu/i);
  if (!a || !b) {
    return { ok: false, photos: [], issues: [err(
      "Kolom tidak ditemukan: " + [!a && "Nama Foto", !b && "Total Count"].filter(Boolean).join(", "),
      "Kolom yang terbaca: " + Object.keys(r0).slice(0, 8).join(", ") + ". Data sebelumnya tetap dipakai.",
      "Ganti judul kolom menjadi Nama Foto, Total Count, Tanggal Foto.",
    )] };
  }
  const raw: RawPhoto[] = js.map((r) => ({ n: r[a], c: r[b], t: c ? r[c] : "" }));
  const { photos, no_count } = engine.preparePhotos(raw);
  const res = photoIssues(photos, no_count);
  const blankNames = raw.filter((r) => String(r.n ?? "").trim() === "" && String(r.c ?? "").trim() !== "").length;
  if (res.ok && blankNames) res.issues.push({ lv: "warn", t: `${blankNames} baris punya Total Count tetapi Nama Foto kosong`, d: "Baris ini dilewati sehingga voucher terkait bisa tampil Tanpa Foto. Penyebab umum: kolom Nama Foto bercampur angka dan teks lalu dibaca kosong oleh Google.", fx: "Muat ulang lewat link Sheet yang memuat gid tab REKAP, atau impor file rekap." });
  if (res.ok && sheetFallback) res.issues.push({ lv: "info", t: "Sheet REKAP tidak ada, memakai sheet pertama", d: "Pastikan sheet pertama memang berisi rekap foto.", fx: "" });
  return res;
}

/** Tempel dari Google Sheet: kolom A:C, pemisah tab / titik koma / koma. */
export function ingestPaste(text: string, engine: Engine): PhotoResult {
  const ls = text.split(/\r?\n/).filter((l) => l.trim());
  if (!ls.length) return { ok: false, photos: [], issues: [err("Tempelan kosong", "Tidak ada teks yang diproses.", "Salin kolom A:C dari sheet REKAP lalu tempel di kotak.")] };
  const sp = ls[0].includes("\t") ? "\t" : ls[0].includes(";") ? ";" : ",";
  const rows = ls.map((l) => l.split(sp).map((x) => x.trim()));
  if (!/\d/.test(rows[0][0])) rows.shift();
  const raw: RawPhoto[] = rows.map((c) => ({ n: c[0], c: c[1] ?? null, t: c[2] || "" }));
  const { photos, no_count } = engine.preparePhotos(raw);
  return photoIssues(photos, no_count);
}

/** Baca file .xlsx/.xls/.csv; pembaca Excel dimuat saat dibutuhkan saja. */
export async function readSheet(file: File, preferred?: string): Promise<{ rows: Row0[]; fallback: boolean }> {
  const XLSX = await import("@e965/xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const has = !!preferred && !!wb.Sheets[preferred];
  const ws = (has && preferred ? wb.Sheets[preferred] : wb.Sheets[wb.SheetNames[0]]);
  return { rows: XLSX.utils.sheet_to_json<Row0>(ws, { defval: "", raw: false }), fallback: !!preferred && !has };
}
