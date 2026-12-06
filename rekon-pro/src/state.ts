/** Keadaan aplikasi, penyimpanan lokal, dan aksi data. */
import type { DupMode, Engine, Issue, Photo, Row, Voucher } from "./engine/types";
import { type Filters, type Me, type Notes, type Qad, defaultFilters } from "./domain";
import { demoData } from "./demo";
import { ingestPaste, ingestPhotoRows, ingestVouchers, readSheet } from "./ingest";

export interface Toast { msg: string; kind: "ok" | "warn" }

export interface AppState {
  engine: Engine;
  view: "home" | "data";
  tab: "list" | "sum" | "qad";
  me: Me;
  v: Voucher[];
  f: Photo[];
  at: string;
  demo: boolean;
  md: DupMode;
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
  toast: Toast | null;
}

// Kunci sama dengan aplikasi lama supaya data di browser yang sama tetap terbaca.
const K = { data: "rkv1", notes: "rkv.notes", qad: "rkv.qad", me: "rkp.me", md: "rkp.md" } as const;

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
export const notify = () => { S.storeErr = storeErr; renderFn(); };

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, kind: Toast["kind"] = "ok") {
  S.toast = { msg, kind };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { S.toast = null; toastFn(); }, 3200);
  toastFn();
}

export function initState(engine: Engine) {
  const saved = jget<{ v?: Voucher[]; f?: Photo[]; at?: string; demo?: boolean }>(K.data, {});
  const me = jget<Me | null>(K.me, null);
  S = {
    engine, view: location.hash === "#/data" ? "data" : "home", tab: "list",
    me: me && me.role ? me : { role: "admin", group: "A", name: "Admin Gudang" },
    v: saved.v ?? [], f: saved.f ?? [], at: saved.at ?? "", demo: !!saved.demo,
    md: jget<DupMode>(K.md, "last"),
    rows: [], bad: [], outOfRange: 0, checks: [], vi: [], fi: [],
    filters: defaultFilters(), im: "d", pg: 1, ps: window.innerWidth < 768 ? 25 : 50,
    notes: jget<Notes>(K.notes, {}), qad: jget<Qad>(K.qad, {}),
    drawer: null, storeErr: false, busy: false, toast: null,
  };
  if (!(S.v.length && S.f.length)) {
    const d = demoData();
    S.v = d.v; S.f = d.f; S.demo = true; S.at = new Date().toISOString();
  }
  recalc();
}

/** Hitung ulang hasil dari data dan mode foto ganda. */
export function recalc() {
  if (S.v.length && S.f.length) {
    const out = S.engine.reconcile({ vouchers: S.v, photos: S.f, mode: S.md });
    S.rows = out.rows; S.bad = out.bad; S.outOfRange = out.out_of_range; S.checks = out.issues;
  } else {
    S.rows = []; S.bad = []; S.outOfRange = 0; S.checks = [];
  }
  // filter yang tidak ada lagi di data baru kembali ke "Semua"
  if (S.filters.dt !== "all" && !S.v.some((v) => v.tgl === S.filters.dt)) S.filters.dt = "all";
  if (S.filters.sh !== "all" && !S.v.some((v) => v.sh === S.filters.sh)) S.filters.sh = "all";
}

function commit() {
  if (!S.demo) S.at = new Date().toISOString();
  jset(K.data, S.demo ? { v: [], f: [] } : { v: S.v, f: S.f, at: S.at, demo: false }); // data contoh tidak disimpan
  recalc();
  S.pg = 1;
}

/** Impor pertama menghapus data contoh dari kedua sisi. */
function dropDemo() {
  if (S.demo) { S.v = []; S.f = []; S.rows = []; S.demo = false; S.at = ""; }
}

// ------------------------------------------------------------------ aksi data

export async function importVoucherFile(file: File) {
  S.busy = true; notify();
  try {
    const { rows } = await readSheet(file);
    const res = ingestVouchers(rows, S.engine);
    S.vi = res.issues;
    if (res.ok) { dropDemo(); S.v = res.vouchers; commit(); toast(`${res.vouchers.length.toLocaleString("id-ID")} voucher dimuat`); }
  } catch (e) {
    S.vi = [{ lv: "err", t: "File tidak bisa dibaca", d: String(e instanceof Error ? e.message : e) + ". Data sebelumnya tetap dipakai.", fx: "Pastikan file berformat .xlsx, .xls, atau .csv dan tidak rusak." }];
  } finally { S.busy = false; notify(); }
}

export async function importPhotoFile(file: File) {
  S.busy = true; notify();
  try {
    const { rows, fallback } = await readSheet(file, "REKAP");
    const res = ingestPhotoRows(rows, S.engine, fallback);
    S.fi = res.issues;
    if (res.ok) { dropDemo(); S.f = res.photos; commit(); toast(`${res.photos.length.toLocaleString("id-ID")} baris foto dimuat`); }
  } catch (e) {
    S.fi = [{ lv: "err", t: "File tidak bisa dibaca", d: String(e instanceof Error ? e.message : e) + ". Data sebelumnya tetap dipakai.", fx: "Pastikan file berformat .xlsx, .xls, atau .csv dan tidak rusak." }];
  } finally { S.busy = false; notify(); }
}

export function importPaste(text: string) {
  const res = ingestPaste(text, S.engine);
  S.fi = res.issues;
  if (res.ok) { dropDemo(); S.f = res.photos; commit(); toast(`${res.photos.length.toLocaleString("id-ID")} baris foto dimuat`); }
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

export function setMode(md: DupMode) {
  S.md = md; jset(K.md, md); recalc(); S.pg = 1; notify();
}

export function setMe(patch: Partial<Me>) {
  S.me = { ...S.me, ...patch };
  S.me.name = S.me.role === "shift" ? `Team Shift · Grup ${S.me.group}` : S.me.role === "spv" ? "Supervisor Shift" : "Admin Gudang";
  jset(K.me, S.me);
  S.filters = { ...defaultFilters() };
  S.pg = 1; S.drawer = null;
  notify();
}

export function setFilters(patch: Partial<Filters>) {
  S.filters = { ...S.filters, ...patch };
  S.pg = 1;
}

export function saveNote(no: string, note: string, extra: { done?: boolean } = {}) {
  const o = S.notes[no] ?? {};
  const now = new Date().toISOString();
  S.notes[no] = { ...o, note: note.trim(), by: S.me.name, at: now, ...extra,
    ...(extra.done === undefined ? {} : { doneBy: extra.done ? S.me.name : "", doneAt: extra.done ? now : "" }) };
  jset(K.notes, S.notes);
}

export function setQad(key: string, value: string) {
  const v = value.replace(/[^\d]/g, "");
  if (v === "") delete S.qad[key]; else S.qad[key] = v;
  jset(K.qad, S.qad);
}
