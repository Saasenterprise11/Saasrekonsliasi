/** Keadaan aplikasi, penyimpanan lokal, dan aksi data. */
import { type ClStore, applyClearing, emptyCl, itemKey, pendingAction } from "./clearing";
import { newestPhotos } from "./recent";
import type { DateOrderOpt, DupMode, Engine, Issue, Photo, Row, Voucher } from "./engine/types";
import { type Filters, type Me, type Notes, type Qad, defaultFilters, kpis } from "./domain";
import { demoData } from "./demo";
import { qualityIssues } from "./quality";
import { diagnose } from "./diagnose";
import { NOTE_MAX } from "./validate";
import { type MergeStats, mergeVouchers } from "./merge";
import { type SyncFailure, SYNC_MESSAGES, csvToRows, isAppsScriptUrl, matrixToRows, sheetTotal, looksLikeHtml, mergeTail, nameCountKeys, parseSheetUrl, tailCsvUrl, sheetCsvUrl, sheetExportUrl } from "./sheetSync";
import type { Row0 } from "./ingest";
import { ingestPaste, ingestPhotoRows, ingestVouchers, readSheet } from "./ingest";

export interface SyncState {
  url: string;          // link Google Sheet rekap foto ("" = tidak dipakai)
  on: boolean;          // refresh otomatis tiap menit
  status: "idle" | "loading" | "ok" | "err";
  last: string;         // ISO waktu tarik terakhir yang berhasil
  rows: number;         // jumlah baris foto yang terbaca pada tarikan terakhir
  err: string;
  fresh: number;        // foto baru yang masuk pada tarikan terakhir
  lastPhoto: string;    // waktu foto terakhir di rekap (apa adanya dari Sheet)
  verified: string;     // ISO waktu terakhir isi rekap terverifikasi (terbaca valid)
  via: "" | "export" | "gviz" | "gviz+tail" | "pub" | "api"; // jalur yang berhasil dipakai menarik CSV
  expected: number;     // total foto menurut ringkasan di sheet (0 bila tak ada)
  pin: string;          // PIN aplikasi untuk sumber Apps Script (disimpan di perangkat ini)
  blank: number;        // baris tanpa Nama Foto yang dilewati (tanda data tidak lengkap)
  recent: Capture[];    // 6 rekap terbaru di Sheet menurut waktu foto (terbaru di atas)
}

/** Satu baris rekap yang tertangkap: 7 angka depan nama foto, qty, waktu foto. */
export interface Capture { no: string; qty: number | null; t: string }

/** Satu baris Log Aktivitas sistem (dilihat Team Shift untuk memastikan rekap masuk). */
export interface ActEntry { t: string; k: "SYSTEM" | "SOURCE" | "DATA" | "WARN" | "VERIFY" | "SYNC" | "ERROR"; m: string; n?: number }

export interface UploadSummary extends Partial<MergeStats> {
  mode: "merge" | "replace";
  file: string;
  /** voucher yang dibaca dari file (setelah baris ganda di dalam file digabung) */
  total: number;
  /** baris bernomor sama di dalam file yang digabung */
  collapsed: number;
  /** jumlah voucher setelah penggabungan */
  after: number;
}

export interface Toast { msg: string; kind: "ok" | "warn" }

export interface AppState {
  engine: Engine;
  view: "home" | "data";
  tab: "list" | "sum" | "qad";
  qadView: "now" | "hist";
  qadMiss: boolean;
  me: Me;
  v: Voucher[];
  f: Photo[];
  at: string;
  demo: boolean;
  md: DupMode;
  /** Format tanggal bergaris miring pada waktu foto di Sheet. auto = disimpulkan dari data. */
  dof: DateOrderOpt;
  cl: ClStore;
  /** pilihan validasi yang belum disimpan, per nomor voucher (tidak disimpan ke perangkat) */
  clPend: Record<string, { conv?: "v" | "i"; fix?: "ok" | "no" }>;
  /** Ringkasan hasil clearing dari hitungan terakhir (tidak disimpan). */
  clr: { conv: number; fixed: number; sugSat: number; sugTypo: number };
  /** Filter PIC pada kartu "Hasil clearing" (halaman Data). */
  clPic: string;
  /** Upload voucher: gabung (data sama tidak dobel, yang Close tidak berubah) atau ganti semua. */
  um: "merge" | "replace";
  /** Ringkasan upload voucher terakhir (hanya sesi ini). */
  vsum: UploadSummary | null;
  rows: Row[];
  bad: string[];
  outOfRange: number;
  checks: Issue[];
  vi: Issue[]; // pesan impor voucher
  fi: Issue[]; // pesan impor foto
  filters: Filters;
  im: "d" | "n";
  pg: number;
  ps: number;
  notes: Notes;
  qad: Qad;
  drawer: string | null;
  storeErr: boolean;
  busy: boolean;
  sync: SyncState;
  log: ActEntry[];
  toast: Toast | null;
}

// Kunci sama dengan aplikasi lama supaya data di browser yang sama tetap terbaca.
const K = { data: "rkv1", notes: "rkv.notes", qad: "rkv.qad", me: "rkp.me", md: "rkp.md2", dof: "rkp.dof", um: "rkp.um", sync: "rkp.sync", log: "rkp.log2", cl: "rkp.cl" } as const;

let storeErr = false;
function jget<T>(k: string, d: T): T {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : d;
  } catch { return d; }
}
function jset(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); storeErr = false; } catch { storeErr = true; }
}

export let S: AppState;
let renderFn: () => void = () => {};
let toastFn: () => void = () => {};
export const setRenderer = (fn: () => void, onToast: () => void) => { renderFn = fn; toastFn = onToast; };
const LOG_MAX = 40;
/** Catat aktivitas. Pesan yang sama dengan entri terakhir jenisnya hanya diperbarui waktunya (tidak menumpuk tiap menit). */
export function logAct(k: ActEntry["k"], m: string) {
  const now = new Date().toISOString();
  const last = [...S.log].reverse().find((e) => e.k === k);
  if (last && last.m === m) { last.t = now; last.n = (last.n ?? 1) + 1; }
  else S.log.push({ t: now, k, m });
  if (S.log.length > LOG_MAX) S.log.splice(0, S.log.length - LOG_MAX);
  jset(K.log, S.log);
}
export const notify = () => { S.storeErr = storeErr; renderFn(); };

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, kind: Toast["kind"] = "ok") {
  S.toast = { msg, kind };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; toastFn(); }, Math.max(3200, msg.length * 55));
  toastFn();
}

export function initState(engine: Engine) {
  const saved = jget<{ v?: Voucher[]; f?: Photo[]; at?: string; demo?: boolean }>(K.data, {});
  const me = jget<Me | null>(K.me, null);
  S = {
    engine, view: location.hash === "#/data" ? "data" : "home", tab: "list", qadView: "now", qadMiss: true,
    me: me && me.role ? me : { role: "admin", group: "A", name: "Admin Gudang" },
    v: saved.v ?? [], f: saved.f ?? [], at: saved.at ?? "", demo: !!saved.demo,
    md: jget<DupMode>(K.md, "newest"),
    dof: jget<DateOrderOpt>(K.dof, "auto"),
    um: jget<"merge" | "replace">(K.um, "merge"),
    vsum: null,
    rows: [], bad: [], outOfRange: 0, checks: [], vi: [], fi: [],
    filters: defaultFilters(), im: "d", pg: 1, ps: window.innerWidth < 768 ? 25 : 50,
    cl: { ...emptyCl(), ...jget<Partial<ClStore>>(K.cl, {}) }, clPend: {}, clr: { conv: 0, fixed: 0, sugSat: 0, sugTypo: 0 }, clPic: "all",
    notes: jget<Notes>(K.notes, {}), qad: jget<Qad>(K.qad, {}),
    drawer: null, storeErr: false, busy: false, toast: null,
    sync: { url: migrateSheetUrl(jget<Partial<SyncState> | null>(K.sync, null)?.url), on: true, status: "idle", last: "", rows: 0, err: "", fresh: 0, lastPhoto: "", verified: "", via: "", expected: 0, pin: "", blank: 0, recent: [], ...jget<Partial<SyncState>>(K.sync, {}) },
    log: jget<ActEntry[]>(K.log, []).slice(-LOG_MAX),
  };
  logAct("SYSTEM", "mulai");
  S.sync.status = "idle"; S.sync.err = "";
  if (!(S.v.length && S.f.length)) {
    const d = demoData();
    S.v = d.v; S.f = d.f; S.demo = true; S.at = new Date().toISOString();
  }
  recalc();
}

/** Hitung ulang hasil dari data dan mode foto ganda. */
export function recalc() {
  if (S.v.length && S.f.length) {
    const out = S.engine.reconcile({ vouchers: S.v, photos: S.f, mode: S.md, date_order: S.dof === "auto" && !S.demo ? "dmy" : S.dof });
    const cr = applyClearing(out.rows, S.cl, S.me.name);
    S.rows = cr.rows; S.bad = out.bad; S.outOfRange = out.out_of_range;
    S.clr = { conv: cr.conv, fixed: cr.fixed, sugSat: cr.sugSat, sugTypo: cr.sugTypo };
    const diag = diagnose({ vouchers: S.v, photos: S.f, rows: cr.rows });
    // Penyebab yang membuat hasil tidak berarti (err/warn) tampil paling atas; info diagnosis di bawah pemeriksaan lain.
    S.checks = [...diag.filter((i) => i.lv === "err" || i.lv === "warn"), ...out.issues, ...qualityIssues(cr.rows), ...diag.filter((i) => i.lv === "info")];
  } else {
    S.rows = []; S.bad = []; S.outOfRange = 0; S.checks = []; S.clr = { conv: 0, fixed: 0, sugSat: 0, sugTypo: 0 };
  }
  // filter yang tidak ada lagi di data baru kembali ke "Semua"
  if (S.filters.dt !== "all" && !S.v.some((v) => v.tgl === S.filters.dt)) S.filters.dt = "all";
  if (S.filters.sh !== "all" && !S.v.some((v) => v.sh === S.filters.sh)) S.filters.sh = "all";
}

/** Ringkasan clearing satu kalimat untuk notifikasi setelah impor ("" bila tidak ada koreksi). */
export function clearingSummary(): string {
  const c = S.clr, parts = [c.conv && `${c.conv} satuan dikonversi`, c.fixed && `${c.fixed} salah ketik diperbaiki`, (c.sugSat + c.sugTypo) && `${c.sugSat + c.sugTypo} saran perlu dicek`].filter(Boolean);
  return parts.length ? `Clearing: ${parts.join(", ")}.` : "";
}

function commit() {
  if (!S.demo) S.at = new Date().toISOString();
  jset(K.data, S.demo ? { v: [], f: [] } : { v: S.v, f: S.f, at: S.at, demo: false }); // data contoh tidak disimpan
  recalc();
  S.pg = 1;
  // Toast impor yang sudah tampil (mis. "N voucher dimuat") ditambah ringkasan clearing dari hitungan terbaru.
  const t = clearingSummary();
  if (t && S.toast?.kind === "ok") S.toast = { ...S.toast, msg: `${S.toast.msg} · ${t}` };
}
const withClr = (m: string) => { const t = clearingSummary(); return t ? `${m} · ${t}` : m; };

/** Impor pertama menghapus data contoh dari kedua sisi. */
function dropDemo() {
  if (S.demo) { S.v = []; S.f = []; S.rows = []; S.demo = false; S.at = ""; }
}

// ------------------------------------------------------------------ aksi data

export async function importVoucherFile(file: File) {
  let afterVoucher = false;
  S.busy = true; notify();
  try {
    const { rows } = await readSheet(file);
    const res = ingestVouchers(rows, S.engine);
    S.vi = res.issues;
    if (res.ok) {
      dropDemo();
      const before = S.v.length;
      const base = { file: file.name, total: res.vouchers.length, collapsed: res.collapsed ?? 0 };
      if (S.um === "replace" || !before) {
        S.v = res.vouchers;
        S.vsum = { ...base, mode: "replace", added: res.vouchers.length, after: S.v.length };
        toast(`${res.vouchers.length.toLocaleString("id-ID")} voucher dimuat`);
      } else {
        const m = mergeVouchers(S.v, res.vouchers);
        S.v = m.merged;
        S.vsum = { ...base, ...m.stats, mode: "merge", after: S.v.length };
        if (m.stats.conflicts.length) S.vi = [...S.vi, { lv: "warn", t: `${m.stats.conflicts.length} voucher Close sudah ada dengan qty berbeda`, d: `Data yang sudah Close dipertahankan. Contoh: ${m.stats.conflicts.slice(0, 3).map((c) => `${c.k} (${c.lama} → ${c.baru})`).join(", ")}.`, fx: "Bila qty baru yang benar, pakai \"Ganti semua\" saat upload atau Reset data." }];
        const n = m.stats;
        toast(`${n.added} baru · ${n.skippedClosed} sudah Close dilewati · ${n.updated} diperbarui`);
      }
      commit(); afterVoucher = true;
    }
  } catch (e) {
    S.vi = [{ lv: "err", t: "File tidak bisa dibaca", d: String(e instanceof Error ? e.message : e) + ". Data sebelumnya tetap dipakai.", fx: "Pastikan file berformat .xlsx, .xls, atau .csv dan tidak rusak." }];
  } finally { S.busy = false; notify(); }
  if (afterVoucher) await compareAfterImport();
}

export async function importPhotoFile(file: File) {
  S.busy = true; notify();
  try {
    const { rows, fallback } = await readSheet(file, "REKAP");
    const res = ingestPhotoRows(rows, S.engine, fallback);
    S.fi = res.issues;
    if (res.ok) { dropDemo(); S.f = res.photos; commit(); toast(withClr(`${res.photos.length.toLocaleString("id-ID")} baris foto dimuat`)); }
  } catch (e) {
    S.fi = [{ lv: "err", t: "File tidak bisa dibaca", d: String(e instanceof Error ? e.message : e) + ". Data sebelumnya tetap dipakai.", fx: "Pastikan file berformat .xlsx, .xls, atau .csv dan tidak rusak." }];
  } finally { S.busy = false; notify(); }
}

export function importPaste(text: string) {
  const res = ingestPaste(text, S.engine);
  S.fi = res.issues;
  if (res.ok) { dropDemo(); S.f = res.photos; commit(); toast(withClr(`${res.photos.length.toLocaleString("id-ID")} baris foto dimuat`)); }
  notify();
}

export function loadDemoData() {
  const d = demoData();
  S.v = d.v; S.f = d.f; S.demo = true; S.vi = []; S.fi = []; S.at = new Date().toISOString();
  recalc(); S.pg = 1;
  toast("Data contoh dimuat");
}

export function resetData() {
  S.v = []; S.f = []; S.rows = []; S.demo = false; S.at = ""; S.vi = []; S.fi = []; S.checks = [];
  S.filters = defaultFilters();
  jset(K.data, { v: [], f: [] });
  toast("Data direset");
}

export function setUploadMode(um: "merge" | "replace") { S.um = um; jset(K.um, um); notify(); }

export function setDateOrder(dof: DateOrderOpt) {
  S.dof = dof; jset(K.dof, dof); recalc(); S.pg = 1; notify();
}

export function setMode(md: DupMode) {
  S.md = md; jset(K.md, md); recalc(); S.pg = 1; notify();
}

export function setMe(patch: Partial<Me>) {
  S.me = { ...S.me, ...patch };
  S.me.name = S.me.role === "shift" ? `Team Shift · Grup ${S.me.group}` : S.me.role === "spv" ? "Supervisor Shift" : "Admin Gudang";
  jset(K.me, S.me);
  S.filters = { ...defaultFilters() };
  // Awal kerja tiap peran: Shift & Supervisor langsung ke antrian tindak lanjut; Admin ke gambaran penuh.
  if (S.me.role !== "admin") S.filters.st = "fu";
  if (S.me.role === "shift" && S.tab === "sum") S.tab = "list";
  S.pg = 1; S.drawer = null;
  notify();
}

export function setFilters(patch: Partial<Filters>) {
  S.filters = { ...S.filters, ...patch };
  S.pg = 1;
}

// ------------------------------------------------------------ validasi gaya Clearing

const clSave = (msg: string) => { jset(K.cl, S.cl); recalc(); toast(msg); };
const clBy = () => S.me.name || "-";
const clAt = () => new Date().toISOString();

/** Validasi satuan: scope "v" hanya voucher ini, "i" semua voucher item yang sama. */
/** Pilih dulu (belum diterapkan); diterapkan saat Simpan. */
export function clPick(no: string, k: "conv" | "fix", v: string) {
  S.clPend[no] = { ...(S.clPend[no] ?? {}), [k]: v } as (typeof S.clPend)[string];
}
/** Terapkan pilihan validasi yang tertunda untuk satu voucher. Mengembalikan true bila ada yang disimpan. */
export function clCommit(no: string): boolean {
  const act = pendingAction(S.rows.find((x) => x.no === no), S.clPend[no]);
  delete S.clPend[no];
  if (!act) return false;
  if (act.kind === "conv") clConvSet(no, act.scope, act.f);
  else if (act.kind === "fix-ok") clFixSet(no, act.to);
  else clRejectTypo(no);
  return true;
}

export function clConvSet(no: string, scope: "v" | "i", f: number) {
  const r = S.rows.find((x) => x.no === no);
  const key = scope === "i" && r && itemKey(r) ? "i:" + itemKey(r) : "v:" + no;
  S.cl.conv[key] = { f, by: clBy(), at: clAt() };
  delete S.cl.rej["c:" + (r ? itemKey(r) : "")];
  clSave(key[0] === "i" ? "Satuan divalidasi untuk item ini" : "Satuan divalidasi untuk voucher ini");
}
/** Batalkan validasi satuan (dan tolak penerapan otomatis untuk item itu). */
export function clConvUndo(no: string) {
  const r = S.rows.find((x) => x.no === no);
  const ik = r ? itemKey(r) : "";
  delete S.cl.conv["v:" + no]; if (ik) delete S.cl.conv["i:" + ik];
  if (r?.ca?.conv?.scope === "auto" && ik) S.cl.rej["c:" + ik] = 1;
  clSave("Validasi satuan dibatalkan");
}
export function clFixSet(no: string, to: string) {
  S.cl.fix[no] = { to, by: clBy(), at: clAt() };
  delete S.cl.rej["t:" + no];
  clSave(`Divalidasi: ${no} = foto ${to}`);
}
export function clFixUndo(no: string) {
  delete S.cl.fix[no]; S.cl.rej["t:" + no] = 1;
  clSave("Dibatalkan: kembali ke perlu dicek");
}
export function clRejectTypo(no: string) { S.cl.rej["t:" + no] = 1; clSave("Saran salah ketik disembunyikan"); }

export function saveNote(no: string, note: string, extra: { done?: boolean } = {}) {
  const o = S.notes[no] ?? {};
  const now = new Date().toISOString();
  S.notes[no] = { ...o, note: note.trim().slice(0, NOTE_MAX), by: S.me.name, at: now, ...extra,
    ...(extra.done === undefined ? {} : { doneBy: extra.done ? S.me.name : "", doneAt: extra.done ? now : "" }) };
  jset(K.notes, S.notes);
}

export function setQad(key: string, value: string) {
  const v = value.replace(/[^\d]/g, "").slice(0, 8); // maks 99.999.999
  if (v === "") delete S.qad[key]; else S.qad[key] = v;
  jset(K.qad, S.qad);
}

// ------------------------------------------------------------ sumber Google Sheet

export const SYNC_EVERY_MS = 15_000;
/** Sheet rekap SIPRAK bawaan: semua perangkat (termasuk Team Shift) langsung terhubung tanpa menu Data. */
/** Link Sheet bawaan lama tersimpan tanpa gid: ganti ke versi ber-gid supaya memakai ekspor CSV mentah. Link lain tidak disentuh. */
export function migrateSheetUrl(saved: string | undefined): string {
  if (saved === undefined) return DEFAULT_SHEET_URL;
  const r = parseSheetUrl(saved), d = parseSheetUrl(DEFAULT_SHEET_URL);
  return r && d && r.kind === "d" && r.id === d.id && !r.gid ? DEFAULT_SHEET_URL : saved;
}
export const DEFAULT_SHEET_URL = "https://docs.google.com/spreadsheets/d/1HUO0bYa-ClVROP8aAsl58tnRvL9mHCGENUQD4sV3yD4/edit#gid=830982428";
const saveSync = () => jset(K.sync, { url: S.sync.url, on: S.sync.on, pin: S.sync.pin });

export function setSync(patch: Partial<Pick<SyncState, "url" | "on" | "pin">>) {
  S.sync = { ...S.sync, ...patch, ...(patch.url !== undefined ? { status: "idle", err: "", last: "", rows: 0, fresh: 0, lastPhoto: "", verified: "", via: "", expected: 0, blank: 0, recent: [] } : {}) };
  if (patch.url !== undefined) logAct("SOURCE", patch.url ? "sheet terhubung" : "sheet diputus");
  saveSync();
}

class SyncError extends Error { constructor(public code: SyncFailure) { super(code); } }

/**
 * Sumber Apps Script (seperti menu Clearing di App Reporting): server membaca tab CLEARING/REKAP dengan getDisplayValues,
 * sehingga tidak ada nama foto yang hilang oleh inferensi tipe kolom gviz. POST teks JSON agar tanpa preflight CORS.
 */
async function fetchClearing(): Promise<Row0[]> {
  const res = await fetch(S.sync.url.trim(), { method: "POST", body: JSON.stringify({ fn: "clearingData", args: [S.sync.pin.trim(), false] }), cache: "no-store" });
  let j: { ok?: boolean; error?: string; data?: { headers?: string[]; rows?: string[][] } };
  try { j = await res.json(); } catch { throw new SyncError("API"); }
  if (!j.ok) throw new SyncError(/PIN/i.test(String(j.error)) ? "PIN" : "API");
  const h = j.data?.headers ?? [], r = j.data?.rows ?? [];
  if (!h.length) throw new SyncError("EMPTY");
  return matrixToRows([h, ...r]);
}

/** Coba endpoint gviz dulu, lalu endpoint ekspor sebagai cadangan. */
async function fetchSheetCsv(ref: NonNullable<ReturnType<typeof parseSheetUrl>>): Promise<{ text: string; via: SyncState["via"] }> {
  // Ekspor CSV mentah lebih dulu bila tab dikenal (gid): endpoint gviz memaksa satu kolom jadi satu tipe, sehingga
  // kolom Nama Foto yang bercampur (angka saja + "4051602_2026-12-08-024545") kehilangan nama jenis minoritas.
  const gviz = sheetCsvUrl(ref), exp = sheetExportUrl(ref);
  const urls = (ref.gid && exp ? [exp, gviz] : [gviz, exp]).filter((u): u is string => !!u);
  const viaOf = (u: string): SyncState["via"] => (u === exp ? "export" : ref.kind === "pub" ? "pub" : "gviz");
  let last: unknown = new SyncError("SHARE");
  for (const u of urls) {
    try {
      const res = await fetch(u, { cache: "no-store" });
      const text = await res.text();
      if (res.ok && !looksLikeHtml(text)) return { text, via: viaOf(u) };
      last = new SyncError(!looksLikeHtml(text) && (res.status === 404 || res.status === 400) ? "NOTFOUND" : "SHARE");
    } catch (e) { last = e; }
  }
  throw last;
}

const hasSource = () => isAppsScriptUrl(S.sync.url) || !!parseSheetUrl(S.sync.url);
let syncing = false;
/** Nama foto pada tarikan sukses terakhir: dasar hitung "baru" saat data belum dimuat/mode contoh. */
let lastNames: Set<string> | null = null;
/** Ada perubahan data yang belum digambar karena pengguna sedang mengetik/membuka detail. */
export let renderPending = false;
export const clearPending = () => { renderPending = false; };

export interface SyncOpts {
  /** true = pemicu timer (senyap, tidak menimpa data contoh, tidak merender saat pengguna sibuk). */
  auto?: boolean;
  /** Dipanggil di awal agar pemanggil tahu pengguna sedang sibuk (mengetik/detail terbuka). */
  busyUi?: () => boolean;
}

/** Potongan ekor yang sudah ditarik (kecuali potongan terakhir): data Sheet hanya bertambah di bawah. */
const tailCache = new Map<string, string>();
/**
 * gviz mengosongkan nama bertipe minoritas di satu kolom. Baris yang namanya kosong dikelompokkan jadi potongan kecil
 * (maks 250 baris), tiap potongan ditarik ulang sendiri sehingga tipenya seragam, lalu digabung ke data utama.
 */
async function recoverBlanks(ref: NonNullable<ReturnType<typeof parseSheetUrl>>, rowsIn: Row0[]): Promise<{ rows: Row0[]; recovered: number }> {
  if (!rowsIn.length) return { rows: rowsIn, recovered: 0 };
  const [nk, ck] = nameCountKeys(rowsIn[0]);
  const blanks: number[] = [];
  rowsIn.forEach((r, i) => { if (String(r[nk] ?? "").trim() === "" && String(r[ck] ?? "").trim() !== "") blanks.push(i + 2); });
  if (!blanks.length) return { rows: rowsIn, recovered: 0 };
  const chunks: [number, number][] = [];
  for (const r of blanks) {
    const c = chunks[chunks.length - 1];
    if (c && r - c[1] <= 40 && r - c[0] < 250) c[1] = r; else chunks.push([r, r]);
  }
  const key = (c: [number, number]) => `${ref.id}|${c[0]}-${c[1]}`;
  const todo = chunks.slice(0, 60);
  const texts: string[] = new Array(todo.length).fill("");
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const i = next++, c = todo[i], k = key(c);
      const hit = tailCache.get(k);
      if (hit !== undefined) { texts[i] = hit; continue; }
      const url = tailCsvUrl(ref, Math.max(2, c[0] - 5), c[1] + 5);
      try {
        const res = url ? await fetch(url, { cache: "no-store" }) : null;
        if (res && res.ok) { texts[i] = await res.text(); if (i < todo.length - 1) tailCache.set(k, texts[i]); }
      } catch { /* potongan gagal: dilewati, peringatan kelengkapan tetap tampil */ }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  let rows = rowsIn, recovered = 0;
  for (const t of texts) { if (!t) continue; const m = mergeTail(rows, t); rows = m.rows; recovered += m.recovered; }
  return { rows, recovered };
}

/**
 * Hanya foto milik voucher yang diunggah yang dibutuhkan. Bila foto untuk nomor-nomor itu belum lengkap di data utama
 * (gviz memotong atau mengosongkan baris), pindai Sheet dari bawah ke atas per potongan 200 baris sampai nomor foto
 * lebih kecil daripada voucher terkecil, lalu gabungkan.
 */
async function scanForVouchers(ref: NonNullable<ReturnType<typeof parseSheetUrl>>, rows: Row0[], keys: string[], expected: number): Promise<{ rows: Row0[]; added: number }> {
  const nums = keys.map((k) => Number(String(k).slice(0, 7))).filter((n) => n > 0);
  if (!nums.length || !rows.length) return { rows, added: 0 };
  const lo = Math.min(...nums);
  const [nk] = nameCountKeys(rows[0]);
  const have = new Set<string>();
  for (const r of rows) { const m = /^\s*(\d{7})/.exec(String(r[nk] ?? "")); if (m) have.add(m[1]); }
  const missing = keys.filter((k) => !have.has(String(k).slice(0, 7))).length;
  if (missing <= keys.length * 0.02) return { rows, added: 0 };
  const SZ = 200;
  let end = Math.max(rows.length + 1, expected) + 700, out = rows, added = 0, empty = 0;
  for (let i = 0; i < 45 && end > 2; i++, end -= SZ) {
    const k = `${ref.id}|S${end}`;
    let t = tailCache.get(k);
    if (t === undefined) {
      const url = tailCsvUrl(ref, Math.max(2, end - SZ + 1), end);
      try { const res = url ? await fetch(url, { cache: "no-store" }) : null; t = res && res.ok ? await res.text() : ""; } catch { t = ""; }
      if (t && i >= 3) tailCache.set(k, t);
    }
    if (!t) { if (++empty > 6) break; continue; }
    const m = mergeTail(out, t); out = m.rows; added += m.recovered;
    const ns = [...t.matchAll(/(?:^|\n)"?\s*(\d{7})/g)].map((x) => Number(x[1]));
    if (ns.length && Math.max(...ns) < lo - 300) break;
  }
  return { rows: out, added };
}

/** Tarik rekap foto dari Google Sheet, hitung ulang hanya bila isinya berubah. */
export async function syncNow(o: SyncOpts = {}): Promise<"changed" | "same" | "error" | "skipped"> {
  const api = isAppsScriptUrl(S.sync.url);
  const ref = api ? null : parseSheetUrl(S.sync.url);
  if ((!ref && !api) || syncing) return "skipped";
  syncing = true;
  if (!o.auto) { S.sync.status = "loading"; notify(); }
  const before = new Set(S.f.map((p) => p.n));
  const hadBefore = !S.demo && before.size > 0;
  const base = hadBefore ? before : lastNames; // pembanding "baru"
  try {
    let rowsIn: Row0[], via: SyncState["via"];
    if (api) { rowsIn = await fetchClearing(); via = "api"; }
    else { const f = await fetchSheetCsv(ref!); rowsIn = csvToRows(f.text); via = f.via; }
    if (!rowsIn.length) throw new SyncError("EMPTY");
    // gviz mengosongkan nama yang tipenya minoritas di kolom. Tarik ulang ekor Sheet (tipe dinilai dari potongan itu) lalu gabungkan.
    let rowsAll = rowsIn, recovered = 0, viaUsed = via;
    if (via === "gviz" && ref) {
      const r = await recoverBlanks(ref, rowsIn);
      rowsAll = r.rows; recovered = r.recovered;
      const sc = await scanForVouchers(ref, rowsAll, S.v.map((v) => v.k), sheetTotal(rowsIn));
      rowsAll = sc.rows; recovered += sc.added;
      if (recovered > 0) viaUsed = "gviz+tail";
    }
    const ing = ingestPhotoRows(rowsAll, S.engine);
    S.fi = ing.issues;
    if (!ing.ok) {
      const i = ing.issues[0];
      S.sync.status = "err"; S.sync.err = [i?.t, i?.fx].filter(Boolean).join(". ") || "Rekap tidak valid. Periksa judul kolom (Nama Foto, Total Count, Tanggal Foto).";
      logAct("ERROR", "ditolak: " + S.sync.err.slice(0, 40));
      return "error";
    }
    S.sync.status = "ok"; S.sync.err = ""; S.sync.last = new Date().toISOString(); S.sync.rows = ing.photos.length;
    // Record baru = nama foto yang belum ada pada tarikan sebelumnya (pemuatan pertama tidak dihitung "baru")
    const fresh = base ? ing.photos.filter((p) => !base.has(p.n)).length : 0;
    S.sync.fresh = fresh; S.sync.verified = S.sync.last;
    // 6 data terbaru menurut WAKTU FOTO (urutan baris Sheet tidak urut waktu, format tanggal bisa bercampur)
    const cap = (p: { n: string; c: number | null; t: string }): Capture => ({ no: /^\d{7}/.exec(String(p.n).trim())?.[0] ?? String(p.n).trim().slice(0, 7), qty: p.c, t: p.t });
    const newest = newestPhotos(ing.photos, 6);
    S.sync.lastPhoto = newest[0]?.t ?? "";
    S.sync.recent = newest.map(cap);
    // log: data terbaru paling atas (dicatat dari yang lama ke baru), tanpa mengulang data yang sudah tercatat
    for (const x of [...newest].reverse()) {
      if (base && base.has(x.n)) continue;
      const c = cap(x), m = `${c.no} qty ${c.qty ?? "gagal"} ${c.t.replace(/\/20\d\d/, "")}`.trim();
      if (!S.log.some((e) => e.k === "DATA" && e.m === m)) logAct("DATA", m);
    }
    const withTs = ing.photos.filter((p) => /_\d{4}-\d{2}-\d{2}-\d{6}/.test(p.n)).length;
    logAct("VERIFY", `${ing.photos.length} foto ok · ${withTs} cap waktu`);
    const [nk, ck] = nameCountKeys(rowsIn[0]);
    const blankMain = rowsIn.filter((r) => String(r[nk] ?? "").trim() === "" && String(r[ck] ?? "").trim() !== "").length;
    S.sync.expected = sheetTotal(rowsIn);
    S.sync.via = viaUsed; S.sync.blank = Math.max(0, blankMain - recovered);
    if (S.sync.blank > 0) logAct("WARN", `${S.sync.blank} baris tanpa nama dilewati`);
    lastNames = new Set(ing.photos.map((p) => p.n));
    // Mode contoh + pemicu otomatis: hanya perbarui monitor, jangan menimpa data contoh.
    if (S.demo && o.auto) { logAct("SYNC", fresh ? `+${fresh} data baru (total ${ing.photos.length})` : "rekap terpantau, data contoh tidak ditimpa"); return "same"; }
    const same = !S.demo && JSON.stringify(ing.photos) === JSON.stringify(S.f);
    if (same) { logAct("SYNC", "tidak ada data baru"); return "same"; }
    logAct("SYNC", hadBefore ? `+${fresh} data baru (total ${ing.photos.length})` : `data awal ${ing.photos.length} foto`);
    dropDemo(); S.f = ing.photos;
    const pg = S.pg;
    commit();
    if (o.auto) S.pg = pg; // refresh otomatis tidak melempar pengguna ke halaman 1
    return "changed";
  } catch (e) {
    // Sheet privat: Google mengalihkan ke halaman login lalu browser memblokirnya (TypeError). Itu hampir selalu soal izin, bukan koneksi.
    const code: SyncFailure = e instanceof SyncError ? e.code : typeof navigator !== "undefined" && navigator.onLine === false ? "OFFLINE" : "SHARE";
    S.sync.status = "err"; S.sync.err = SYNC_MESSAGES[code];
    logAct("ERROR", { PIN: "PIN ditolak", API: "Apps Script tidak menjawab", SHARE: "sheet belum dibagikan", NOTFOUND: "sheet tidak ditemukan", OFFLINE: "tidak ada koneksi", EMPTY: "sheet kosong" }[code]);
    return "error";
  } finally {
    syncing = false;
    if (o.auto) {
      // render senyap: hanya bila ada perubahan atau status berubah, dan pengguna tidak sedang sibuk
      if (o.busyUi?.()) renderPending = true; else notify();
    } else notify();
  }
}

/** Tombol Compare: tarik terbaru lalu ringkas hasilnya. */
export async function compareNow() {
  if (!hasSource()) { toast("Hubungkan Google Sheet rekap foto di menu Data", "warn"); return; }
  const r = await syncNow();
  if (r === "error") { toast(S.sync.err || "Gagal menarik rekap foto", "warn"); return; }
  if (!S.v.length) { toast("Rekap foto diperbarui. Impor laporan voucher untuk membandingkan.", "warn"); return; }
  const K = kpis(S.rows, S.me, S.filters, S.notes);
  toast(`${r === "same" ? "Tidak ada perubahan rekap" : "Rekap diperbarui"} · ${K.ok} sesuai · ${K.followUp} perlu tindak lanjut`);
}

/** Dipakai setelah impor voucher: langsung bandingkan dengan rekap terbaru. */
export const compareAfterImport = () => (hasSource() ? compareNow() : Promise.resolve());
