/** Tampilan sebagai string HTML (Tailwind). Semua teks dari data di-escape. */
import { convText } from "../clearing";
import { uniquePhotoCount } from "../recent";
import type { Issue, Row, Status } from "../engine/types";
import { dataScore } from "../quality";
import {
  GROUPS, ROLE_LABEL, STATUS_HELP, STATUS_KEYS, STATUS_LABEL, type Role,
  canImport, visibleToMe, groupShift, isDone, isLead, itemStats, kpis, needsFollowUp, qadRecap, tableRows, currentShift, defaultFilters, qadLocked, shiftDay, shiftWindow,
} from "../domain";
import { isClosed } from "../merge";
import { noteRequired } from "../validate";
import { S, SYNC_EVERY_MS } from "../state";
import { dcls, esc, fD, fDT, fmt, icon, pctS, sgn, shortItem, type IconName } from "./format";

export const QUICK = ["Foto diulang", "Voucher dikoreksi", "Menunggu konfirmasi QAD", "Qty sudah dicek ulang", "Lori tidak ditemukan"];

const BADGE: Record<Status, string> = {
  ok: "bg-st-ok-bg text-st-ok",
  no: "bg-st-no-bg text-st-no",
  cl: "bg-st-cl-bg text-st-cl",
  wl: "bg-st-wl-bg text-st-wl",
  ocr: "bg-st-ocr-bg text-st-ocr",
  or: "bg-st-or-bg text-st-or",
};
const FILL: Record<Status, string> = {
  ok: "bg-st-ok", no: "bg-st-no", cl: "bg-st-cl", wl: "bg-st-wl", ocr: "bg-st-ocr", or: "bg-st-or",
};
const ISSUE_BOX: Record<Issue["lv"], string> = {
  err: "border-st-no/40 bg-st-no-bg text-st-no",
  warn: "border-st-wl/40 bg-st-wl-bg text-st-wl",
  info: "border-st-cl/40 bg-st-cl-bg text-st-cl",
  ok: "border-st-ok/40 bg-st-ok-bg text-st-ok",
};

export const adjChip = (r: Row) => (r.ca?.conv ? `<span class="badge bg-st-ok-bg text-st-ok" title="Satuan divalidasi">satuan</span>` : r.ca?.fx ? `<span class="badge bg-st-ok-bg text-st-ok" title="Salah ketik divalidasi">salah ketik</span>` : r.ca?.sat ? `<span class="badge bg-st-wl-bg text-st-wl" title="Kemungkinan beda satuan">cek satuan</span>` : r.ca?.mr ? `<span class="badge bg-st-wl-bg text-st-wl" title="Nomor mirip foto lain">mirip ${esc(r.ca.mr.k)}</span>` : "");
export const badge = (st: Status) => `<span class="badge ${BADGE[st]}">${STATUS_LABEL[st]}</span>`;

export function issues(list: Issue[]): string {
  return list
    .map((i) => `<div class="flex gap-3 rounded-lg border p-3 text-sm ${ISSUE_BOX[i.lv]}" role="${i.lv === "err" ? "alert" : "status"}">
      ${icon(i.lv === "ok" ? "check" : i.lv === "info" ? "info" : "alert", "mt-0.5 size-4")}
      <div class="min-w-0 text-ink"><b>${esc(i.t)}</b><div class="text-ink-2">${esc(i.d)}</div>${i.fx ? `<div class="mt-1 text-muted"><b>Solusi:</b> ${esc(i.fx)}</div>` : ""}</div></div>`)
    .join("");
}

const pageHead = (title: string, sub: string, actions = "") =>
  `<div class="mb-4 flex flex-wrap items-center justify-between gap-3"><div class="min-w-0"><h1 class="text-lg font-semibold tracking-tight">${title}</h1><p class="mt-0.5 text-[13px] text-muted">${sub}</p></div><div class="relative flex w-full flex-wrap items-center gap-2 sm:w-auto">${actions}</div></div>`;

const panel = (title: string, sub: string, body: string, right = "") =>
  `<section class="card"><div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5"><div><h3 class="text-sm font-semibold">${title}</h3><p class="text-xs text-muted">${sub}</p></div>${right}</div><div class="p-3">${body}</div></section>`;

// -------------------------------------------------------------------- shell


/** Kerangka ala AppSheet: bar atas dengan menu tab (Daftar · Ringkasan · Rekap QAD · Data) di semua ukuran layar. */
const MENU: { id: "list" | "sum" | "qad" | "data"; label: string; ic: IconName }[] = [
  { id: "list", label: "Daftar voucher", ic: "list" },
  { id: "sum", label: "Ringkasan", ic: "chart" },
  { id: "qad", label: "Rekap QAD", ic: "table" },
  { id: "data", label: "Data", ic: "db" },
];

const roleSelect = (id: string) => `<label class="sr-only" for="${id}">Peran</label><select id="${id}" class="inp w-full" data-chg="role">${(Object.keys(ROLE_LABEL) as Role[]).map((r) => `<option value="${r}"${r === S.me.role ? " selected" : ""}>${ROLE_LABEL[r]}</option>`).join("")}</select>`;
const groupSelect = (id: string) => S.me.role === "shift" ? `<label class="sr-only" for="${id}">Grup</label><select id="${id}" class="inp w-full" data-chg="mygroup">${GROUPS.map((g) => `<option value="${g}"${g === S.me.group ? " selected" : ""}>Grup ${g}</option>`).join("")}</select>` : "";
/** Menu per peran: Team Shift = Tugas saya, Rekap QAD, Data (impor); Ringkasan hanya SPV/Admin. */
const menuFor = (me: { role: Role }) => (me.role === "shift" ? MENU.filter((n) => n.id !== "sum").map((n) => (n.id === "list" ? { ...n, label: "Tugas saya" } : n)) : MENU);
const activeMenu = () => { const t = S.view === "data" ? "data" : S.tab; return menuFor(S.me).some((n) => n.id === t) ? t : "list"; };
const engineLabel = () => (S.engine.kind === "rust-wasm" ? `Rust · WASM v${esc(S.engine.version)}` : "TypeScript");

/** Menu jendela di pojok kiri (ponsel/tablet): semua menu + peran + info mesin. */
export function menuPanelView(): string {
  const on = activeMenu();
  return `<div class="flex h-12 shrink-0 items-center justify-between border-b border-line pl-4 pr-2"><b id="mTitle" class="text-sm font-semibold">REKON</b><button class="tap grid size-11 place-items-center rounded-md hover:bg-hover" data-act="mclose" aria-label="Tutup menu">${icon("x", "size-5")}</button></div>
  <nav class="grid gap-0.5 p-2" aria-label="Menu">${menuFor(S.me).map((n) => `<button class="tap flex h-12 items-center gap-3 rounded-md px-3 text-left text-[14px] ${on === n.id ? "bg-brand-50 font-semibold text-brand" : "text-ink-2 hover:bg-hover"}" data-act="menu" data-k="${n.id}"${on === n.id ? ' aria-current="page"' : ""}>${icon(n.ic, "size-5")}${n.label}</button>`).join("")}</nav>
  <div class="mt-2 grid gap-2 border-t border-line p-4"><span class="text-xs font-medium text-muted">Peran</span>${roleSelect("role-m")}${groupSelect("grp-m")}</div>
  <p class="mt-auto border-t border-line p-4 text-xs text-faint">Mesin: ${engineLabel()}</p>`;
}

export function shell(content: string): string {
  const active = activeMenu(), me = S.me;
  const cur = menuFor(me).find((n) => n.id === active) ?? MENU[0];
  const tabTop = (n: (typeof MENU)[number]) =>
    `<button class="tap -mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[13px] font-medium ${active === n.id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}" data-act="menu" data-k="${n.id}" role="tab" aria-selected="${active === n.id}">${icon(n.ic)}${n.label}</button>`;
  const tabBottom = (n: (typeof MENU)[number]) =>
    `<button class="tap flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active === n.id ? "text-brand" : "text-muted"}" data-act="menu" data-k="${n.id}" role="tab" aria-selected="${active === n.id}">${icon(n.ic, "size-5")}${n.id === "list" ? (S.me.role === "shift" ? "Tugas" : "Daftar") : n.label}</button>`;
  const mark = `<svg class="size-6 shrink-0 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5v14M10 5v14M15 5v14M20 5v14M2.5 16.5 22 7.5"/></svg>`;
  return `<header class="safe-t sticky top-0 z-30 border-b border-line bg-surface lg:hidden"><div class="flex h-12 items-center gap-1 px-1">
      <button class="tap grid size-11 shrink-0 place-items-center rounded-md hover:bg-hover" data-act="mopen" aria-label="Buka menu" aria-haspopup="dialog">${icon("menu", "size-5")}</button>
      <span class="truncate text-sm font-semibold">${cur.label}</span>
      <span class="ml-auto truncate pr-3 text-xs text-muted">${ROLE_LABEL[me.role]}${me.role === "shift" ? ` · Grup ${esc(me.group)}` : ""}</span></div></header>
  <header class="safe-t sticky top-0 z-30 hidden border-b border-line bg-surface lg:block">
    <div class="mx-auto flex h-12 max-w-[1280px] items-center gap-3 px-8">
      <a href="#/" class="flex items-center gap-2 text-sm font-bold tracking-[0.18em]" aria-label="REKON">${mark}<span>REKON</span></a>
      <div class="ml-auto flex items-center gap-2"><div class="w-36">${roleSelect("role")}</div>${me.role === "shift" ? `<div class="w-28">${groupSelect("grp")}</div>` : ""}</div></div>
    <nav class="mx-auto flex max-w-[1280px] px-7" role="tablist" aria-label="Menu utama">${menuFor(me).map(tabTop).join("")}</nav></header>
  <main class="mx-auto max-w-[1280px] px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-8 lg:pt-6">${content}<p class="mt-8 hidden text-xs text-faint lg:block">Mesin hitung: ${engineLabel()}</p></main>
  <nav class="safe-b2 fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface lg:hidden" role="tablist" aria-label="Menu utama">${menuFor(me).map(tabBottom).join("")}</nav>`;
}

// --------------------------------------------------------------------- data

/** Ringkasan upload voucher terakhir: apa yang baru, dilewati (sudah Close), atau diperbarui. */
const uploadSummary = () => {
  const u = S.vsum;
  if (!u) return "";
  const chip = (n: number | undefined, label: string, cls = "bg-hover text-ink-2") => (n ? `<span class="badge ${cls}">${fmt(n)} ${label}</span>` : "");
  const body = u.mode === "replace"
    ? chip(u.total, "voucher dimuat (data lama diganti)")
    : `${chip(u.added, "baru", "bg-st-ok-bg text-st-ok")}${chip(u.skippedClosed, "sudah Close, dilewati")}${chip(u.updated, "diperbarui")}${chip(u.promoted, "naik jadi Close", "bg-st-ok-bg text-st-ok")}${chip(u.unchanged, "tidak berubah")}`;
  return `<div class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted" role="status"><span>Upload terakhir (${esc(u.file)}):</span>${body}${chip(u.collapsed, "baris ganda digabung")}<span>· total ${fmt(u.after)} voucher</span></div>`;
};

/** Voucher yang belum Close di WMS: angkanya masih bisa berubah. */
const wmsChip = (no: string) => {
  const vs = S.v.find((x) => x.k === no)?.vs;
  return vs && !isClosed(vs) ? `<span class="badge bg-st-wl-bg text-st-wl" title="Voucher belum Close di WMS; qty masih bisa berubah">WMS: ${esc(vs)}</span>` : "";
};

const syncClock = () => (S.sync.last ? new Date(S.sync.last).toLocaleTimeString("id-ID") : "");

/** Status sumber rekap foto: dipakai di kartu Data dan di strip halaman utama. */
const syncStatus = () => {
  const sy = S.sync;
  if (sy.status === "loading") return `<span class="spin"></span>Menarik rekap foto…`;
  if (sy.status === "err") return `<span class="text-st-no">${esc(sy.err)}</span>`;
  if (!sy.url) return "";
  return `Terhubung${sy.rows ? ` · ${fmt(sy.rows)} baris terbaca` : ""}${sy.expected > 0 && sy.rows < sy.expected * 0.98 ? ` ⚠ kurang, sheet mencatat ${fmt(sy.expected)}` : ""}${sy.on ? ` · otomatis tiap ${SYNC_EVERY_MS / 1000} detik` : " · refresh otomatis mati"}${syncClock() ? ` · terakhir ${syncClock()}` : ""}`;
};

const sheetBlock = () => `<section><h3 class="text-sm font-semibold">Dari Google Sheet (otomatis)</h3>
  <p class="mt-0.5 text-xs text-muted">Tempel link Sheet (tab REKAP) atau link Apps Script <b>/exec</b> beserta PIN: server membaca rekap langsung, tanpa nama foto yang hilang. Rekap ditarik otomatis tiap ${SYNC_EVERY_MS / 1000} detik, dan langsung dibandingkan setelah laporan voucher diimpor.</p>
  <div class="mt-3 flex flex-col gap-2 sm:flex-row"><input id="sheet-url" class="inp min-w-0 flex-1" type="url" inputmode="url" autocomplete="off" placeholder="https://docs.google.com/spreadsheets/d/…" value="${esc(S.sync.url)}" aria-label="Link Google Sheet">
    <input id="sheet-pin" class="inp w-full sm:w-32" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN (Apps Script)" value="${esc(S.sync.pin)}" aria-label="PIN untuk link Apps Script">
    <button class="btn btn-primary" data-act="sync-save">Simpan &amp; tarik</button>${S.sync.url ? `<button class="btn" data-act="sync-clear">Putuskan</button>` : ""}</div>
  ${S.sync.url ? `<label class="mt-3 flex items-center gap-2 text-[13px]"><input type="checkbox" class="size-4 accent-[var(--brand)]" data-chg="sync-auto"${S.sync.on ? " checked" : ""}>Refresh otomatis tiap ${SYNC_EVERY_MS / 1000} detik</label>` : ""}
  ${syncStatus() ? `<p class="mt-2 flex items-center gap-2 text-xs text-muted" role="status">${syncStatus()}</p>` : ""}
  <details class="mt-3 text-xs text-muted"><summary class="tap flex cursor-pointer items-center">Cara membagikan Sheet</summary><ul class="mt-2 list-disc space-y-1 pl-5"><li>Google Sheet → Bagikan → Akses umum → <b>Siapa saja yang memiliki link: Pelihat</b>. Atau File → Bagikan → Publikasikan ke web.</li><li>Kolom: Nama Foto, Total Count, Tanggal Foto (judul di baris pertama).</li><li>Siapa pun yang memegang link bisa membaca rekap, jadi jangan taruh data sensitif di tab itu.</li></ul></details></section>`;

/** Hasil clearing untuk orang yang sedang mengimpor: ringkasan, lalu voucher yang dikoreksi/disarankan (bisa difilter PIC). */
function clearingCard(): string {
  if (S.busy) return `<section class="card mt-4 p-4" aria-label="Hasil clearing"><h2 class="text-sm font-semibold">Hasil clearing</h2><p class="mt-2 flex items-center gap-2 text-sm text-muted" role="status"><span class="spin"></span>Clearing dihitung setelah file selesai dibaca…</p></section>`;
  if (!S.rows.length) return "";
  const c = S.clr, mine = S.rows.filter((r) => r.ca && visibleToMe(r, S.me, undefined, true));
  const pics = [...new Set(mine.map((r) => r.pic || "(tanpa PIC)"))].sort();
  const pic = pics.includes(S.clPic) ? S.clPic : "all";
  const rank = (r: Row) => (r.ca?.sat || r.ca?.mr ? 0 : 1);   // saran yang butuh keputusan lebih dulu
  const shown = mine.filter((r) => pic === "all" || (r.pic || "(tanpa PIC)") === pic).sort((a, b) => rank(a) - rank(b) || a.no.localeCompare(b.no));
  const tile = (n: number, label: string, tone: string) => `<div class="rounded-lg border p-2.5 ${n ? tone : "border-line text-muted"}"><div class="num text-xl font-semibold">${fmt(n)}</div><div class="text-xs">${label}</div></div>`;
  const kind = (r: Row): [string, string] => r.ca?.sat ? ["Kemungkinan beda satuan", ISSUE_BOX.warn] : r.ca?.mr ? ["Mungkin salah ketik", ISSUE_BOX.warn] : r.ca?.conv ? ["Satuan divalidasi", ISSUE_BOX.ok] : ["Salah ketik divalidasi", ISSUE_BOX.ok];
  const detail = (r: Row) => r.ca?.sat ? `WMS ${r.qty == null ? "–" : fmt(r.qty)} = foto ${r.cnt == null ? "–" : fmt(r.cnt)} · ${esc(convText(r.ca.sat.f))}`
    : r.ca?.mr ? `foto ${esc(r.ca.mr.k)} tanpa voucher · keyakinan ${r.ca.mr.rank}`
    : r.ca?.conv ? esc(convText(r.ca.conv.f)) : `memakai foto ${esc(r.ca?.fx?.to ?? "")}`;
  const item = (r: Row) => { const [t, tone] = kind(r); return `<li><button class="tap grid w-full gap-1 p-3 text-left active:bg-hover" data-act="open" data-no="${esc(r.no)}"><span class="flex items-center justify-between gap-2"><span class="num font-semibold">${esc(r.no)}</span><span class="badge border ${tone}">${t}</span></span><span class="text-xs text-muted">PIC ${esc(r.pic || "–")} · ${esc(r.item)}</span><span class="text-xs text-ink-2">${detail(r)} · kini ${esc(STATUS_LABEL[r.st])}</span></button></li>`; };
  const head = shown.slice(0, 8), rest = shown.slice(8);
  const todo = shown.filter((r) => r.ca?.sat || r.ca?.mr).length;
  return `<section class="card mt-4 p-4" aria-label="Hasil clearing">
    <div class="flex items-center justify-between gap-3"><h2 class="text-sm font-semibold">Hasil clearing</h2><span class="badge ${c.sugSat + c.sugTypo ? "bg-st-wl-bg text-st-wl" : "bg-st-ok-bg text-st-ok"}" role="status">${c.sugSat + c.sugTypo ? `${fmt(c.sugSat + c.sugTypo)} perlu dicek` : "Tidak ada yang perlu dicek"}</span></div>
    <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">${tile(c.conv, "Satuan dikonversi", ISSUE_BOX.ok)}${tile(c.fixed, "Salah ketik diperbaiki", ISSUE_BOX.ok)}${tile(c.sugSat, "Saran beda satuan", ISSUE_BOX.warn)}${tile(c.sugTypo, "Saran salah ketik", ISSUE_BOX.warn)}</div>
    ${mine.length ? `<div class="mt-3 flex flex-wrap items-center justify-between gap-2"><span class="text-xs text-muted">${todo ? `${fmt(todo)} menunggu keputusan · ketuk voucher untuk memvalidasi` : "Semua koreksi sudah divalidasi"}</span>
      ${pics.length > 1 ? `<label class="sr-only" for="clpic">Filter PIC</label><select id="clpic" class="inp h-9" data-chg="clpic"><option value="all">Semua PIC</option>${pics.map((x) => `<option value="${esc(x)}"${x === pic ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>` : ""}</div>
      <ul class="mt-2 divide-y divide-line rounded-lg border border-line">${head.map(item).join("")}</ul>
      ${rest.length ? `<details class="mt-2 rounded-lg border border-line"><summary class="tap flex cursor-pointer items-center px-3 text-sm font-medium">Tampilkan ${fmt(rest.length)} lainnya</summary><ul class="divide-y divide-line border-t border-line">${rest.map(item).join("")}</ul></details>` : ""}`
      : `<p class="mt-3 text-sm text-muted">Tidak ada koreksi clearing: semua voucher dibaca apa adanya.</p>`}
  </section>`;
}

export function dataView(): string {
  const dz = (id: string, n: number, ok: boolean, title: string, a: string, b: string) =>
    `<label for="${id}" class="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-3.5 hover:bg-hover ${ok ? "border-st-ok/60 bg-st-ok-bg/40" : "border-line-strong"}">
      <span class="grid size-9 shrink-0 place-items-center rounded-md ${ok ? "bg-st-ok-bg text-st-ok" : "bg-hover text-muted"}">${ok ? icon("check") : `<b class="text-sm">${n}</b>`}</span>
      <span class="min-w-0"><b class="block text-sm">${title}</b><span class="block text-xs text-muted">${ok ? a : b}</span></span></label>`;
  const waitV = S.v.length && !S.f.length;
  const waitF = S.f.length && !S.v.length;
  const info = (t: string, d: string): Issue => ({ lv: "info", t, d, fx: "" });
  const list = [
    ...(S.storeErr ? [{ lv: "warn", t: "Penyimpanan browser bermasalah", d: "Data dan catatan tidak bisa disimpan di perangkat ini dan akan hilang saat halaman ditutup.", fx: "Jangan pakai mode Private/Incognito, bebaskan ruang penyimpanan, lalu impor ulang. Ekspor CSV untuk cadangan." } as Issue] : []),
    ...S.vi, ...S.fi,
    ...(waitV ? [info("Menunggu Rekap Foto", "Laporan voucher sudah dimuat. Hasil rekonsiliasi tampil setelah rekap foto dimuat.")] : []),
    ...(waitF ? [info("Menunggu Laporan Voucher", "Rekap foto sudah dimuat. Hasil rekonsiliasi tampil setelah laporan voucher dimuat.")] : []),
  ];
  const ready = S.v.length && S.f.length;
  return `${pageHead("Data voucher &amp; foto", "Muat laporan voucher dari WMS dan rekap foto hasil counting.",
    `<button class="btn" data-act="demo">Muat data contoh</button>${(S.v.length || S.f.length) && S.me.role === "admin" ? `<button class="btn btn-danger" data-act="reset">Reset data</button>` : ""}`)}
  <div class="card p-4">
    <h2 class="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Langkah 1 · Laporan voucher</h2>
    ${dz("fv", 1, S.v.length > 0, "Laporan Voucher", `${fmt(S.v.length)} voucher dimuat`, "Pilih file .xlsx dari WMS")}
    <div class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">Saat upload
      <select class="inp h-8" data-chg="uploadmode" aria-label="Mode upload voucher"><option value="merge"${S.um === "merge" ? " selected" : ""}>gabungkan (tidak dobel)</option><option value="replace"${S.um === "replace" ? " selected" : ""}>ganti semua data</option></select></div>
    ${uploadSummary()}
    <div class="mt-5"><h2 class="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Langkah 2 · Rekap foto</h2></div>
    ${isLead(S.me) ? sheetBlock() : ""}
    <details class="mt-3 rounded-lg border border-line p-3"${isLead(S.me) ? "" : " open"}><summary class="cursor-pointer text-sm font-medium">${isLead(S.me) ? "Cara lain: unggah file atau tempel" : "Unggah file atau tempel"}</summary>
      <div class="mt-3">${dz("ff", 2, S.f.length > 0, "Rekap Foto", `${fmt(S.f.length)} baris foto dimuat`, "Pilih .xlsx / .csv (Nama Foto, Total Count)")}</div>
      <p class="mt-3 text-xs text-muted">Atau salin kolom A:C sheet REKAP (Nama Foto, Total Count, Tanggal Foto) lalu tempel di sini.</p>
      <textarea id="paste" rows="4" class="inp my-2 block h-auto w-full py-2 font-mono text-xs" placeholder="Tempel di sini"></textarea>
      <button class="btn btn-primary" data-act="paste">Proses tempelan</button></details>
    <input id="fv" type="file" accept=".xlsx,.xls,.csv" hidden data-chg="file-v"><input id="ff" type="file" accept=".xlsx,.xls,.csv" hidden data-chg="file-f">
    ${S.busy ? `<p class="mt-3 flex items-center gap-2 text-sm text-muted" role="status"><span class="spin"></span>Membaca file…</p>` : ""}
    <div class="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">Foto ganda (mis. 4033996 dan 4033996(1)) dihitung 1, pakai count
      <select class="inp h-8" data-chg="mode" aria-label="Aturan foto ganda"><option value="newest"${S.md === "newest" ? " selected" : ""}>foto terbaru (disarankan)</option><option value="last"${S.md === "last" ? " selected" : ""}>terbaru yang terbaca</option><option value="max"${S.md === "max" ? " selected" : ""}>count terbesar</option></select></div>
    <div class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">Format tanggal foto di Sheet
      <select class="inp h-8" data-chg="dateorder" aria-label="Format tanggal foto"><option value="auto"${S.dof === "auto" ? " selected" : ""}>otomatis (disarankan)</option><option value="dmy"${S.dof === "dmy" ? " selected" : ""}>hari/bulan/tahun (19/10/2026)</option><option value="mdy"${S.dof === "mdy" ? " selected" : ""}>bulan/hari/tahun (10/19/2026)</option></select></div>
    ${list.length ? `<div class="mt-4 grid gap-2">${issues(list)}</div>` : ""}
    ${clearingCard()}
    ${ready ? `<h2 class="mb-2 mt-5 flex items-center justify-between text-sm font-semibold">Pemeriksaan data<span class="badge ${dataScore(S.rows) >= 95 ? "bg-st-ok-bg text-st-ok" : "bg-st-ocr-bg text-st-ocr"}">Kualitas data ${dataScore(S.rows)}/100</span></h2><div class="grid gap-2">${S.checks.length ? issues(S.checks) : issues([{ lv: "ok", t: "Data lolos semua pemeriksaan", d: "Tidak ada masalah ditemukan pada voucher maupun foto.", fx: "" }])}</div>
      ${S.bad.length ? `<details class="mt-3 rounded-lg border border-line"><summary class="tap flex cursor-pointer items-center justify-between px-3 text-sm font-medium"><span>${fmt(S.bad.length)} nama foto tidak terbaca</span><span aria-hidden="true" class="text-faint">▾</span></summary><div class="border-t border-line p-3"><p class="text-xs text-muted">Nama foto harus memuat satu nomor voucher 7 angka, mis. <span class="font-mono">4033996</span>, <span class="font-mono">4033996(1)</span>, atau <span class="font-mono">IMG_4033996.jpg</span>. Foto di bawah ini diabaikan sampai namanya diperbaiki.</p><ul class="mt-2 max-h-56 divide-y divide-line overflow-auto rounded-md border border-line text-[13px]">${S.bad.slice(0, 100).map((n) => `<li class="break-all px-2.5 py-1.5 font-mono">${esc(n.trim() === "" ? "(kosong)" : n)}</li>`).join("")}</ul>${S.bad.length > 100 ? `<p class="mt-1 text-xs text-muted">Menampilkan 100 dari ${fmt(S.bad.length)}.</p>` : ""}<button class="btn btn-sm mt-2" data-act="copy-bad">Salin daftar</button></div></details>` : ""}
      <a class="btn btn-primary mt-4" href="#/">Lihat hasil rekonsiliasi</a>` : ""}
  </div>`;
}

// --------------------------------------------------------------------- home

/** Log aktivitas ala terminal: Team Shift melihat apakah rekap dari Google Sheet sudah masuk. */
export const UIS = { log: false };
export function activityLogView(): string {
  const sy = S.sync;
  const hm = (iso: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour12: false }) : "--:--:--");
  const short = sy.expected > 0 && sy.rows < sy.expected * 0.98;
  const stale = sy.verified ? Date.now() - Date.parse(sy.verified) > 60_000 : false;
  const state = !sy.url ? ["Belum terhubung", "bg-st-wl-bg text-st-wl"]
    : sy.blank > 0 || short ? ["Data tidak lengkap", "bg-st-no-bg text-st-no"]
    : sy.status === "err" ? ["Gagal tarik data", "bg-st-no-bg text-st-no"]
    : !sy.verified ? ["Menunggu data", "bg-st-wl-bg text-st-wl"]
    : stale ? ["Terlambat", "bg-st-wl-bg text-st-wl"]
    : ["Rekap masuk", "bg-st-ok-bg text-st-ok"];
  const tag: Record<string, [string, string]> = { SYSTEM: ["SYS ", "term-dim"], SOURCE: ["SRC ", "term-dim"], VERIFY: ["OK  ", "term-ok"], SYNC: ["SYNC", "term-ok"], DATA: ["NEW ", "term-data"], WARN: ["WARN", "term-warn"], ERROR: ["ERR ", "term-err"] };
  const lines = [...S.log].reverse().slice(0, 14).map((e) => {
    const [t, c] = tag[e.k] ?? [e.k, "term-dim"];
    return `<li class="${c}"><span class="term-dim">${hm(e.t)}</span> ${t} ${esc(e.m)}${e.n && e.n > 1 ? ` <span class="term-dim">x${e.n}</span>` : ""}</li>`;
  }).join("");
  const via = sy.via || "-";
  return `<details id="actlog" class="card mb-4" aria-label="Log aktivitas sistem"${UIS.log ? " open" : ""}>
    <summary class="tap block cursor-pointer list-none p-4 [&::-webkit-details-marker]:hidden"><span class="flex items-center justify-between gap-3"><span class="text-xs font-semibold uppercase tracking-wider text-muted">Rekap masuk?</span><span class="flex shrink-0 items-center gap-2"><span class="badge ${state[1]}" role="status">${state[0]}</span><span class="text-faint" aria-hidden="true">▾</span></span></span>
      <span class="tnum mt-1 block text-[13px] text-ink-2">total <b>${sy.verified ? fmt(sy.rows) : "-"}</b> · baru <b class="${sy.fresh ? "text-st-ok" : ""}">${sy.verified ? fmt(sy.fresh) : "-"}</b> · cek ${sy.verified ? `<span data-ago="${sy.verified}"></span>` : "belum"}</span>
      ${sy.recent.length ? `<span class="mt-2 grid gap-0.5 font-mono text-xs text-ink-2">${sy.recent.slice(0, 3).map((c, i) => `<span class="flex justify-between gap-3${i === 2 ? " max-sm:hidden" : ""}"><span>${esc(c.no)} · qty ${c.qty ?? "gagal"}</span><span class="text-muted">${esc(c.t.replace(/\/20\d\d/, ""))}</span></span>`).join("")}</span>` : ""}</summary>
    <div class="px-4 pb-4"><ul class="term" aria-live="polite" aria-label="Log terminal">
      <li class="term-dim">$ tail -f rekap.log <span class="term-dim" data-clock aria-hidden="true"></span></li>
      <li>total <b>${sy.verified ? fmt(sy.rows) : "-"}</b> · foto unik <b>${sy.verified ? fmt(uniquePhotoCount(S.f)) : "-"}</b> · baru <b class="${sy.fresh ? "term-ok" : ""}">${sy.verified ? fmt(sy.fresh) : "-"}</b></li>
      <li class="term-dim">terakhir ${esc(sy.lastPhoto || "-")}</li>
      <li class="term-dim">sync ${sy.verified ? `${hm(sy.verified)} · <span data-ago="${sy.verified}"></span>` : "belum"} · ${via} · b${typeof __BUILD__ === "string" ? esc(__BUILD__.replace(/^\d+-/, "")) : "dev"}</li>
      ${short ? `<li class="term-err" role="alert">! terbaca ${fmt(sy.rows)} dari ${fmt(sy.expected)} foto di ringkasan sheet</li>` : ""}
      ${sy.blank > 0 ? `<li class="term-err" role="alert">! ${fmt(sy.blank)} baris nama kosong, data belum lengkap</li>` : ""}
      <li class="term-dim">────────────────────</li>
      ${lines || `<li class="term-dim">(belum ada aktivitas)</li>`}
      <li class="term-ok"><span class="term-cur">_</span></li>
    </ul></div>
  </details>`;
}

export function homeView(): string {
  const { me, rows, filters: f, notes } = S;
  const ready = S.v.length && S.f.length;
  const mi = "tap w-full px-3 py-2 text-left text-[13px] hover:bg-hover";
  const menu = ready && me.role === "shift" ? `<button class="btn" data-act="lori">Lori tanpa foto</button>` : ready ? `<details class="menu sm:relative"><summary class="btn list-none [&::-webkit-details-marker]:hidden">Ekspor <span aria-hidden="true" class="text-faint">▾</span></summary>
    <div class="absolute right-0 top-full z-20 mt-1 w-52 max-w-full rounded-md border border-line bg-surface py-1 shadow-md sm:top-auto sm:max-w-none"><button class="${mi}" data-act="lori">Lori tanpa foto</button><button class="${mi}" data-act="copy">Salin hasil (Sheet/Excel)</button>${isLead(me) ? `<button class="${mi}" data-act="csv">Ekspor CSV</button>` : ""}</div></details>` : "";
  if (S.tab === "qad" && ready) {
    return pageHead("Rekap QAD", me.role === "shift" ? `Grup ${esc(me.group)} · isi Qty QAD untuk shift yang sedang berjalan.` : "Qty QAD per shift dan riwayat pengisian.", "") + qadView();
  }
  let h = pageHead(me.role === "shift" ? "Tugas hari ini" : me.role === "spv" ? "Antrian tindak lanjut" : "Rekonsiliasi voucher",
    me.role === "shift" ? `Grup ${esc(me.group)} · ${fD(shiftDay())}. Selesaikan voucher yang selisih atau belum ada foto.` : me.role === "spv" ? "Voucher yang belum beres, per grup dan shift. Tandai sudah dicek setelah ditindaklanjuti." : "Qty voucher WMS dibandingkan hasil counting foto. Kelola sumber data dan kesehatannya di sini.",
    `${S.sync.url ? `<button class="btn btn-primary" data-act="compare"${S.sync.status === "loading" ? " disabled" : ""}>${icon("sync", S.sync.status === "loading" ? "animate-spin" : "")}Compare</button>` : ""}${canImport(me) ? `<a class="btn ${ready || S.sync.url ? "" : "btn-primary"}" href="#/data">Import data</a>` : ""}${menu}`);
  if (me.role === "shift" && !S.rows.some((r) => r.gr === me.group && r.tgl === shiftDay())) {
    const n = 0;
    h += `<div class="mb-3 flex gap-3 rounded-md border border-line bg-surface-2 p-3 text-[13px]" role="status"><div class="min-w-0"><b>Shift hari ini · ${fD(shiftDay())} · Grup ${esc(me.group)}</b><div class="text-muted">${n ? `${fmt(n)} voucher hari ini. Data hari sebelumnya tidak ditampilkan.` : "Belum ada voucher hari ini. Tampilan terisi setelah data hari ini diimpor; data hari sebelumnya tidak ditampilkan."}</div></div></div>`;
  }

  if (me.role !== "admin") h += activityLogView();

  if (!ready) {
    return h + `<div class="card grid place-items-center gap-3 px-6 py-12 text-center"><span class="grid size-12 place-items-center rounded-full bg-brand-50 text-brand">${icon("file", "size-6")}</span><div><b class="block text-base text-ink">Belum ada data untuk direkonsiliasi</b><span class="mx-auto mt-1 block max-w-sm text-[13px] text-muted">Muat laporan voucher dari WMS dan rekap foto Counthings. Hasil tampil otomatis setelah keduanya masuk.</span></div><div class="flex flex-wrap justify-center gap-2"><a class="btn btn-primary" href="#/data">Import data</a><button class="btn" data-act="demo">Coba data contoh</button></div></div>`;
  }

  // Penyebab utama kenapa tidak ada yang cocok (mis. rekap foto belum menjangkau nomor voucher): jangan sampai terlewat.
  const cause = S.checks.find((i) => i.lv === "err");
  if (cause) h += `<a href="#/data" class="mb-3 flex gap-3 rounded-lg border p-3 text-sm ${ISSUE_BOX.err}" role="alert">${icon("alert", "mt-0.5 size-4 shrink-0")}<div class="min-w-0 text-ink"><b>${esc(cause.t)}</b><div class="text-ink-2">${esc(cause.d)}</div><div class="mt-1 font-medium">${esc(cause.fx)} · Lihat diagnosa →</div></div></a>`;
  if (me.role !== "shift") h += `<div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">${S.demo ? `<span class="badge bg-st-wl-bg text-st-wl">DATA CONTOH</span><span class="text-muted">Bukan data asli.</span>` : `<span class="badge bg-st-ok-bg text-st-ok">Data aktif</span>`}
    <span class="tnum text-muted">${fmt(S.v.length)} voucher · ${fmt(uniquePhotoCount(S.f))} foto${S.at ? ` · dimuat ${fDT(S.at)}` : ""}</span>${S.checks.filter((i) => i.lv !== "ok").length + (S.storeErr ? 1 : 0) ? `<a href="#/data" class="badge hit bg-st-wl-bg text-st-wl" title="Lihat penjelasan dan solusinya">${S.checks.filter((i) => i.lv !== "ok").length + (S.storeErr ? 1 : 0)} peringatan data</a>` : ""}${S.sync.url ? `<span class="flex items-center gap-1.5 text-xs text-muted">· Google Sheet: ${syncStatus()}</span>` : isLead(me) ? `<a class="hit text-xs font-medium text-brand" href="#/data">· Hubungkan Google Sheet</a>` : ""}</div>`;
  // KPI: satu strip, bukan empat kartu
  const K = kpis(rows, me, f, notes);
  const kpi = (label: string, val: string, sub: string, k = "", extra = "", cls = "") => {
    const tag = k ? "button" : "div";
    return `<${tag} class="kpi-cell ${cls} ${k ? "hover:bg-hover" : ""}" ${k ? `data-act="st" data-k="${k}"` : ""}><div class="text-xs text-muted">${label}</div><div class="num mt-1 text-[22px] font-semibold leading-7">${val}</div><div class="mt-1 text-xs text-muted">${sub}</div>${extra}</${tag}>`;
  };
  const pctW = Math.min(100, Math.max(0, Math.round(K.total ? (K.ok / K.total) * 100 : 0)));
  const kQty = kpi("Qty WMS → Count foto", `${fmt(K.qty)}<span class="text-sm font-normal text-muted"> → ${fmt(K.count)}</span>`, `<span class="${dcls(K.selisih)}">Selisih ${sgn(K.selisih)}</span> · tanpa foto ${fmt(K.noPhotoQty)}`, "", "", "!hidden lg:!block");
  const kFoto = kpi("Voucher / Foto", `${fmt(K.total)} / ${fmt(K.withPhoto)}`, K.total - K.withPhoto ? `<span class="text-st-no">${fmt(K.total - K.withPhoto)} belum ada foto</span>` : "Semua ada foto", "no", "", "!hidden lg:!block");
  const kOk = kpi("Tingkat kesesuaian", `<span class="text-st-ok">${pctS(K.pct)}</span>`, `${fmt(K.ok)} dari ${fmt(K.total)} voucher sesuai`, "ok", `<i class="absolute inset-x-0 bottom-0 h-1 bg-hover"><b class="block h-full bg-st-ok" style="width:${pctW}%"></b></i>`);
  const kFu = kpi("Perlu tindak lanjut", `<span class="${K.followUp ? "text-st-no" : ""}">${fmt(K.followUp)}</span>`, `${fmt(K.checked)} sudah dicek`, "fu");
  if (me.role !== "shift") h += `<div class="mb-2 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:mb-4 lg:grid-cols-4">${kOk}${kFoto}${kQty}${kFu}</div>
    <details class="mb-4 rounded-lg border border-line bg-surface text-[13px] lg:hidden"><summary class="tap flex cursor-pointer items-center justify-between px-3.5 py-2.5 text-muted">Rincian foto &amp; qty<span aria-hidden="true">▾</span></summary><dl class="grid gap-2 border-t border-line px-3.5 py-3"><div class="flex justify-between gap-3"><dt class="text-muted">Voucher / Foto</dt><dd class="num font-semibold">${fmt(K.total)} / ${fmt(K.withPhoto)}</dd></div><div class="flex justify-between gap-3"><dt class="text-muted">Tanpa foto</dt><dd class="num ${K.total - K.withPhoto ? "text-st-no" : ""}">${fmt(K.total - K.withPhoto)}</dd></div><div class="flex justify-between gap-3"><dt class="text-muted">Qty WMS</dt><dd class="num font-semibold">${fmt(K.qty)}</dd></div><div class="flex justify-between gap-3"><dt class="text-muted">Count foto</dt><dd class="num font-semibold">${fmt(K.count)}</dd></div><div class="flex justify-between gap-3"><dt class="text-muted">Selisih</dt><dd class="num font-semibold ${dcls(K.selisih)}">${sgn(K.selisih)}</dd></div></dl></details>`;

  // filter umum (berlaku untuk semua tab)
  const base = S.v.filter((v) => me.role !== "shift" || (v.gr === me.group && v.tgl === shiftDay()));
  const ds = [...new Set(base.map((v) => v.tgl))].sort();
  const shs = [...new Set(base.map((v) => v.sh))].sort();
  const chips: [string, string][] = [];
  // "Perlu tindak lanjut" adalah tampilan awal Shift & Supervisor, bukan filter yang perlu dihapus.
  if (f.st !== "all" && !(f.st === "fu" && me.role !== "admin")) chips.push(["st", f.st === "fu" ? "Perlu tindak lanjut" : f.st === "dup" ? "Foto ganda" : STATUS_LABEL[f.st as Status]]);
  if (f.item) chips.push(["item", shortItem(f.item)]);
  if (f.q) chips.push(["q", "Cari " + f.q]);
  const anyFilter = chips.length > 0 || f.dt !== "all" || f.gr !== "all" || f.sh !== "all";
  if (me.role === "shift") {
    const tot = K.total, todo = K.followUp, beres = Math.max(0, tot - todo), w = tot ? Math.round((beres / tot) * 100) : 0;
    h += `<section class="card relative mb-4 overflow-hidden p-4" aria-label="Ringkasan tugas hari ini"><div class="flex items-end justify-between gap-4"><div><div class="text-xs text-muted">${todo ? "Perlu ditangani" : "Semua voucher hari ini"}</div><div class="num mt-1 text-4xl font-semibold leading-none ${todo ? "text-st-no" : "text-st-ok"}">${todo ? fmt(todo) : "Beres"}</div></div><div class="text-right text-[13px] text-muted"><b class="num text-ink">${fmt(beres)}</b> dari <span class="num">${fmt(tot)}</span> voucher beres</div></div><i class="absolute inset-x-0 bottom-0 h-1 bg-hover"><b class="block h-full bg-st-ok" style="width:${w}%"></b></i></section>`;
  }
  if (me.role === "spv") {
    const q = GROUPS.map((g) => [g, rows.filter((r) => r.gr === g && needsFollowUp(r, notes)).length] as const);
    h += `<section class="mb-4" aria-label="Antrian per grup"><h2 class="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Antrian per grup</h2><div class="grid grid-cols-4 gap-2">${q.map(([g, c]) => `<button class="card tap p-3 text-left hover:bg-hover ${f.gr === g ? "!border-brand" : ""}" data-act="grp" data-k="${g}" aria-pressed="${f.gr === g}"><span class="text-xs text-muted">Grup ${g}</span><b class="num block text-xl leading-7 ${c ? "text-st-no" : "text-st-ok"}">${fmt(c)}</b></button>`).join("")}</div></section>`;
  }
  const sel = "inp w-full sm:w-auto";
  const selects = `${me.role === "shift" ? "" : `<select class="${sel} col-span-2 sm:col-span-1" data-chg="dt" aria-label="Tanggal"><option value="all">Semua tanggal</option>${ds.map((d) => `<option value="${esc(d)}"${d === f.dt ? " selected" : ""}>${fD(d)}</option>`).join("")}</select>`}
    ${isLead(me) ? `<select class="${sel}" data-chg="gr" aria-label="Grup"><option value="all">Semua grup</option>${GROUPS.map((g) => `<option value="${g}"${g === f.gr ? " selected" : ""}>Grup ${g}</option>`).join("")}</select>` : ""}
    <select class="${sel}" data-chg="sh" aria-label="Shift"><option value="all">Semua shift</option>${shs.map((s) => `<option value="${esc(s)}"${s === f.sh ? " selected" : ""}>Shift ${esc(s)}</option>`).join("")}</select>`;
  const sortKey = `${f.sk}|${f.sd}`;
  const sortSel0 = (cls: string) => `<select class="inp ${cls}" data-chg="sort" aria-label="Urutan">${([["no|1", "Urut: No voucher"], ["d|1", "Urut: Counthings kurang dulu"], ["d|-1", "Urut: Counthings lebih dulu"], ["qty|-1", "Urut: Qty terbesar"]] as const).map(([v, l]) => `<option value="${v}"${v === sortKey ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  const nSel = (f.dt !== "all" ? 1 : 0) + (f.gr !== "all" ? 1 : 0) + (f.sh !== "all" ? 1 : 0);
  h += `<details class="mb-2 sm:hidden"><summary class="btn w-full list-none justify-between [&::-webkit-details-marker]:hidden"><span>Filter &amp; urutan${nSel ? ` · <b class="text-brand">${nSel} aktif</b>` : ""}</span><span aria-hidden="true" class="text-faint">▾</span></summary><div class="mt-2 grid grid-cols-2 gap-2">${selects}${S.tab === "list" ? sortSel0("col-span-2 w-full") : ""}</div></details>
  <div class="mb-3 flex flex-wrap items-center gap-2">
    <div class="hidden flex-wrap items-center gap-2 sm:flex">${selects}</div>
    ${chips.map(([k, l]) => `<button class="rounded-md border border-line bg-surface px-2 py-1 text-xs hover:bg-hover" data-act="clear" data-k="${k}" aria-label="Hapus filter ${esc(l)}">${esc(l)} ✕</button>`).join("")}
    ${anyFilter ? `<button class="btn btn-sm" data-act="clear" data-k="all">Reset semua</button>` : ""}</div>`;

  if (S.tab === "sum" && me.role !== "shift") return h + summaryView(K);
  if (S.tab === "qad") return h + qadView();

  // ---- Daftar voucher
  const T: [string, string, number][] = [["all", "Semua", K.scopeSize], ["fu", "Perlu tindak lanjut", K.followUp], ["ok", "Sesuai", K.byStatus.ok], ["no", "Tidak ada foto", K.byStatus.no], ["cl", "Lebih", K.byStatus.cl], ["wl", "Kurang", K.byStatus.wl]];
  if (K.byStatus.ocr) T.push(["ocr", "OCR gagal", K.byStatus.ocr]);
  if (K.byStatus.or) T.push(["or", "Tanpa voucher", K.byStatus.or]);
  const dn = tableRows(rows, me, { ...f, st: "dup", q: "" }, notes).length;
  if (dn) T.push(["dup", "Foto ganda", dn]);
  const sortSel = (cls: string) => `<select class="inp ${cls}" data-chg="sort" aria-label="Urutan">${([["no|1", "Urut: No voucher"], ["d|1", "Urut: Counthings kurang dulu"], ["d|-1", "Urut: Counthings lebih dulu"], ["qty|-1", "Urut: Qty terbesar"]] as const).map(([v, l]) => `<option value="${v}"${v === sortKey ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  h += `<div class="no-sb -mx-4 mb-3 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Status">${(me.role === "shift" ? T.filter(([k]) => ["fu", "all", "ok"].includes(k)) : T).map(([k, l, n]) => `<button role="tab" aria-selected="${f.st === k}" class="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] ${f.st === k ? "bg-brand-50 font-semibold text-brand" : "text-ink-2 hover:bg-hover"}" data-act="st" data-k="${k}">${l}<span class="num text-xs ${f.st === k ? "" : "text-muted"}">${fmt(n)}</span></button>`).join("")}</div>
  <div class="sticky top-[calc(3rem+env(safe-area-inset-top,0px))] z-20 -mx-4 mb-3 grid gap-2 bg-bg px-4 py-2 sm:mx-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-0 sm:py-0 lg:static">
    <div class="relative"><span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint">${icon("search")}</span><input id="q" class="inp w-full pl-9 uppercase placeholder:normal-case" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Cari no voucher atau no lori" value="${esc(f.q)}" aria-label="Cari"></div>
    ${sortSel("hidden w-auto sm:block")}</div>
  <div id="vList">${tableView()}</div>
  <details class="mt-4 text-[13px]"><summary class="tap flex items-center cursor-pointer text-muted hover:text-ink">Panduan: arti setiap status dan tindakan</summary><div class="mt-2 grid gap-2">${STATUS_KEYS.map((k) => `<div class="flex items-start gap-3">${badge(k)}<div class="text-ink-2">${esc(STATUS_HELP[k][0])} <b>${esc(STATUS_HELP[k][1])}</b></div></div>`).join("")}</div></details>`;
  return h;
}

function summaryView(K: ReturnType<typeof kpis>): string {
  const { me, rows, filters: f } = S;
  const total = Math.max(1, K.scopeSize);
  const present = STATUS_KEYS.filter((k) => K.byStatus[k]);
  const bar = present.map((k) => `<button class="${FILL[k]} h-full ${f.st !== "all" && f.st !== k ? "opacity-30" : ""}" style="flex:${K.byStatus[k]}" data-act="st" data-k="${k}" title="${STATUS_LABEL[k]}: ${fmt(K.byStatus[k])}" aria-label="${STATUS_LABEL[k]}: ${fmt(K.byStatus[k])}"></button>`).join("");
  const comp = present.map((k) => `<button class="tap grid w-full grid-cols-[0.75rem_minmax(0,1fr)_auto_3rem] items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-hover ${f.st === k ? "bg-brand-50" : ""}" data-act="st" data-k="${k}"><i class="size-2.5 rounded-sm ${FILL[k]}"></i><span>${STATUS_LABEL[k]}</span><b class="num">${fmt(K.byStatus[k])}</b><span class="num text-right text-muted">${K.byStatus[k] / total < 0.005 ? "<1" : Math.round((K.byStatus[k] / total) * 100)}%</span></button>`).join("");

  const items = itemStats(rows, me, f, S.im);
  const mx = Math.max(1, ...items.map((o) => Math.abs(S.im === "d" ? o.d : o.n)));
  const itemBody = items.length ? items.map((o) => {
    const v = S.im === "d" ? o.d : o.n, w = Math.round((Math.abs(v) / mx) * 100);
    return `<button class="tap flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-hover ${f.item === o.item ? "bg-brand-50" : ""}" data-act="item" data-item="${esc(o.item)}" title="${esc(shortItem(o.item))}"><span class="w-28 shrink-0 truncate sm:w-40">${esc(shortItem(o.item))}</span><span class="h-1.5 flex-1 overflow-hidden rounded-full bg-hover"><i class="block h-full rounded-full ${S.im === "d" ? (v < 0 ? "bg-st-no" : "bg-st-cl") : "bg-st-wl"}" style="width:${w}%"></i></span><b class="num w-14 text-right sm:w-16 ${S.im === "d" ? dcls(v) : ""}">${S.im === "d" ? sgn(v) : v}</b></button>`;
  }).join("") : `<p class="p-2 text-[13px] text-muted">Tidak ada selisih pada filter ini.</p>`;

  const gs = groupShift(rows, me, f);
  const gsBody = gs.map((g) => {
    const on = f.dt === g.tgl && f.gr === g.gr && f.sh === g.sh;
    const at = `data-act="seg" data-dt="${esc(g.tgl)}" data-gr="${esc(g.gr)}" data-sh="${esc(g.sh)}"`;
    return `<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-md px-2 py-2 sm:grid-cols-[11rem_minmax(0,1fr)_5rem] ${on ? "bg-brand-50" : ""}"><button class="min-h-11 text-left text-[13px] sm:min-h-0" ${at} data-st="all"><b>Grup ${esc(g.gr)} · Shift ${esc(g.sh)}</b><span class="block text-xs text-muted">${fD(g.tgl)} · foto ${g.withPhoto}/${g.total}</span></button>
      <b class="num text-right text-[13px] sm:col-start-3 sm:row-start-1 ${dcls(g.selisih)}" title="Selisih count − WMS">${sgn(g.selisih)}</b>
      <div class="col-span-2 flex h-8 overflow-hidden rounded-sm bg-hover sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:h-5">${STATUS_KEYS.filter((x) => g.byStatus[x]).map((x) => `<button class="${FILL[x]} h-full min-w-1 text-[10px] font-semibold text-white ${on && f.st !== "all" && f.st !== x ? "opacity-30" : ""}" style="flex:${g.byStatus[x]}" ${at} data-st="${x}" aria-label="Grup ${esc(g.gr)} Shift ${esc(g.sh)} ${STATUS_LABEL[x]}: ${g.byStatus[x]}" title="Grup ${esc(g.gr)} · Shift ${esc(g.sh)} · ${STATUS_LABEL[x]}: ${g.byStatus[x]}">${(g.byStatus[x] as number) / g.total > 0.08 ? g.byStatus[x] : ""}</button>`).join("")}</div></div>`;
  }).join("") || `<p class="p-2 text-[13px] text-muted">Belum ada data.</p>`;

  return `<div class="grid gap-4 lg:grid-cols-2">
    ${panel("Komposisi status", "Pilih baris untuk membuka daftarnya", `<div class="mb-2 flex h-2.5 overflow-hidden rounded-sm bg-hover">${bar}</div>${comp}`)}
    ${panel("Item dengan selisih terbesar", "Pilih baris untuk fokus ke satu item", itemBody,
      `<div class="seg"><button class="${S.im === "d" ? "on" : ""}" data-act="im" data-k="d">Selisih qty</button><button class="${S.im === "n" ? "on" : ""}" data-act="im" data-k="n">Bermasalah</button></div>`)}
    <div class="lg:col-span-2">${panel("Per grup &amp; shift", "Pilih nama atau warna untuk membuka daftarnya", `<div class="grid gap-0.5">${gsBody}</div>`)}</div></div>`;
}

function qadView(): string {
  const { me, rows } = S;
  const cur = currentShift(), curKey = `${cur.tgl}|${cur.sh}`;
  const all = qadRecap(rows, me, defaultFilters(), S.qad, true);
  const now = all.find((o) => o.key === curKey);
  const past = all.filter((o) => o.key < curKey).sort((x, y) => (x.key < y.key ? 1 : -1));
  const missing = past.filter((o) => o.status === "Belum diisi");
  const QB: Record<string, string> = { "Belum diisi": "bg-st-ocr-bg text-st-ocr", OK: "bg-st-ok-bg text-st-ok", Selisih: "bg-st-no-bg text-st-no" };
  const field = (o: (typeof all)[number]) => qadLocked(o.key, o.qad !== "", me)
    ? `<span class="flex items-center gap-2"><b class="num text-sm">${esc(o.qad)}</b><span class="badge bg-st-ocr-bg text-st-ocr" title="Shift lampau yang sudah terisi tidak bisa diubah">Terkunci</span></span>`
    : `<span class="flex items-center gap-2"><input class="inp num w-28 text-right" inputmode="numeric" enterkeyhint="done" data-qad="${esc(o.key)}" data-saved="${esc(o.qad)}" value="${esc(o.qad)}" placeholder="isi QAD" aria-label="Qty QAD ${esc(o.key)}"><button class="btn btn-sm ${o.qad ? "" : "btn-primary"}" data-act="qadsave" data-key="${esc(o.key)}" disabled>${o.qad ? "Tersimpan ✓" : "Simpan"}</button></span>`;
  const seg = (k: "now" | "hist", label: string) => `<button class="${S.qadView === k ? "on" : ""}" data-act="qadv" data-k="${k}">${label}</button>`;
  const head = `<div class="mb-3 flex flex-wrap items-center justify-between gap-2"><div class="seg">${seg("now", "Shift berjalan")}${seg("hist", `Riwayat${missing.length ? ` · ${missing.length} belum diisi` : ""}`)}</div></div>`;

  if (S.qadView === "now") {
    const warn = missing.length ? `<button class="mb-3 flex w-full items-start gap-3 rounded-md border border-st-wl/40 bg-st-wl-bg p-3 text-left text-[13px]" data-act="qadv" data-k="hist">${icon("alert", "mt-0.5")}<span class="text-ink"><b>${missing.length} shift sebelumnya belum diisi QAD.</b><span class="block text-ink-2">Ketuk untuk cek riwayat dan melengkapinya.</span></span></button>` : "";
    const body = now
      ? `<div class="flex flex-wrap items-center justify-between gap-2"><div><div class="text-[15px] font-semibold">Shift ${esc(cur.sh)} · ${fD(cur.tgl)}</div><div class="text-xs text-muted">Pukul ${shiftWindow(cur.sh)} · sedang berjalan</div></div><span class="badge ${QB[now.status]}">${now.status}</span></div>
        <dl class="mt-3 grid grid-cols-3 gap-2 text-xs"><div><dt class="text-muted">Qty WMS</dt><dd class="num text-base font-semibold">${fmt(now.wms)}</dd></div><div><dt class="text-muted">Counthings</dt><dd class="num text-base font-semibold">${fmt(now.cnt)}</dd></div><div><dt class="text-muted">Abnormal</dt><dd class="num text-base font-semibold ${now.abnormal ? "text-st-no" : ""}">${now.abnormal ? fmt(now.abnormal) : "–"}</dd></div></dl>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3"><span class="text-[13px] font-medium">Qty QAD</span>${field(now)}</div>
        <p class="mt-2 text-xs text-muted">Status OK bila Qty WMS, Counthings, dan QAD sama. Ketuk Simpan setelah mengisi.</p>`
      : `<div class="grid place-items-center gap-1 p-6 text-center text-[13px] text-muted"><b class="text-ink">Belum ada voucher untuk Shift ${esc(cur.sh)} hari ini</b>Pukul ${shiftWindow(cur.sh)}. Rekap muncul setelah data shift ini diimpor.</div>`;
    return `${head}${warn}<section class="card p-4">${body}</section>`;
  }

  const list = S.qadMiss ? missing : past;
  const chk = `<label class="mb-3 flex items-center gap-2 text-[13px]"><input type="checkbox" class="size-4" data-chg="qadmiss"${S.qadMiss ? " checked" : ""}>Tampilkan hanya yang belum diisi (${missing.length})</label>`;
  if (!list.length) return `${head}${chk}<div class="card grid place-items-center gap-1 p-8 text-center text-[13px] text-muted"><b class="text-ink">${S.qadMiss ? "Semua shift sebelumnya sudah diisi" : "Belum ada riwayat"}</b>${S.qadMiss ? "Tidak ada QAD yang terlewat." : "Riwayat muncul setelah shift berganti."}</div>`;
  return `${head}${chk}<section class="card overflow-hidden">
    <div class="hidden overflow-x-auto md:block"><table class="w-full"><thead><tr><th>Tanggal</th><th>Shift</th><th class="text-right">Qty WMS</th><th class="text-right">Counthings</th><th class="text-right">Abnormal</th><th>Status</th><th class="text-right">Qty QAD</th></tr></thead><tbody>
    ${list.map((o) => `<tr><td class="whitespace-nowrap font-medium">${fD(o.tgl)}</td><td>${esc(o.sh)}</td><td class="num text-right">${fmt(o.wms)}</td><td class="num text-right">${fmt(o.cnt)}</td><td class="num text-right ${o.abnormal ? "text-st-no" : ""}">${o.abnormal ? fmt(o.abnormal) : "–"}</td><td><span class="badge ${QB[o.status]}">${o.status}</span></td><td class="text-right">${field(o)}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="divide-y divide-line md:hidden">${list.map((o) => `<div class="grid gap-2 p-3"><div class="flex items-center justify-between gap-2"><b class="text-[13px]">${fD(o.tgl)} · Shift ${esc(o.sh)}</b><span class="badge ${QB[o.status]}">${o.status}</span></div>
      <dl class="grid grid-cols-3 gap-2 text-xs"><div><dt class="text-muted">Qty WMS</dt><dd class="num text-sm font-semibold">${fmt(o.wms)}</dd></div><div><dt class="text-muted">Counthings</dt><dd class="num text-sm font-semibold">${fmt(o.cnt)}</dd></div><div><dt class="text-muted">Abnormal</dt><dd class="num text-sm font-semibold ${o.abnormal ? "text-st-no" : ""}">${o.abnormal ? fmt(o.abnormal) : "–"}</dd></div></dl>
      <div class="flex items-center justify-between gap-2 text-xs text-muted">Qty QAD ${field(o)}</div></div>`).join("")}</div></section>`;
}

export function tableView(): string {
  const { me, rows, filters: f, notes, ps } = S;
  const a = tableRows(rows, me, f, notes);
  const pc = Math.max(1, Math.ceil(a.length / ps));
  if (S.pg > pc) S.pg = pc;
  if (S.pg < 1) S.pg = 1;
  if (!a.length) {
    const done = f.st === "fu" && !f.q && !f.item;
    return `<div class="card grid place-items-center gap-3 px-6 py-10 text-center"><span class="grid size-11 place-items-center rounded-full ${done ? "bg-st-ok-bg text-st-ok" : "bg-hover text-muted"}">${icon(done ? "check" : "list", "size-5")}</span><div><b class="block text-sm text-ink">${done ? "Tidak ada yang perlu ditindaklanjuti" : "Tidak ada voucher yang cocok"}</b><span class="mt-0.5 block text-[13px] text-muted">${done ? "Semua voucher di cakupan ini sudah beres." : "Coba ubah filter atau kata kunci."}</span></div><button class="btn" data-act="clear" data-k="all">${done ? "Lihat semua voucher" : "Reset filter"}</button></div>`;
  }
  const s = a.slice((S.pg - 1) * ps, S.pg * ps);
  const mark = (r: Row) => (notes[r.no]?.done ? ` · <span class="text-st-ok">✓ sudah dicek</span>` : notes[r.no]?.note ? " · catatan" : "");
  const pg = (k: string, label: string, dis: boolean) => `<button class="btn btn-sm min-w-11" data-act="pg" data-k="${k}"${dis ? " disabled" : ""}>${label}</button>`;
  return `<div class="card overflow-hidden"><div class="hidden overflow-x-auto md:block"><table class="w-full"><thead><tr><th>Voucher</th><th>Lori · PIC</th><th class="hidden lg:table-cell">Tanggal · Shift</th><th class="text-right">WMS</th><th class="text-right">Count</th><th class="text-right">Selisih</th><th>Keterangan</th></tr></thead><tbody>
  ${s.map((r) => `<tr class="sbar cursor-pointer hover:bg-hover" data-st="${r.st}" tabindex="0" data-act="open" data-no="${esc(r.no)}"><td><div class="font-mono font-semibold">${esc(r.no)}</div><div class="max-w-64 truncate text-xs text-muted">${esc(r.item ? shortItem(r.item) : "Foto tanpa voucher")}${r.dup ? ` · <span class="text-st-no">foto ganda ×${r.n}</span>` : ""}${mark(r)}</div></td>
    <td><div class="font-mono">${r.lo ? esc(r.lo) : "–"}</div><div class="font-mono text-xs text-muted">${r.pic ? esc(r.pic) : "–"}</div></td><td class="hidden whitespace-nowrap lg:table-cell"><div>${r.tgl ? fD(r.tgl) : "–"}</div><div class="text-xs text-muted">${r.gr ? `Grup ${esc(r.gr)} · Shift ${esc(r.sh)}` : "–"}</div></td>
    <td class="num text-right">${r.qty == null ? "–" : fmt(r.qty)}</td><td class="num text-right">${r.cnt == null ? "–" : fmt(r.cnt)}</td><td class="num text-right ${r.d == null ? "text-faint" : r.d === 0 ? "text-faint" : `font-semibold ${dcls(r.d)}`}">${r.d == null ? "–" : sgn(r.d)}</td><td>${badge(r.st)}${adjChip(r)}</td></tr>`).join("")}
  </tbody></table></div>
  <ul class="divide-y divide-line md:hidden">${s.map((r) => `<li class="sbar" data-st="${r.st}"><button class="grid w-full gap-1.5 p-3 text-left active:bg-hover" data-act="open" data-no="${esc(r.no)}">
    <span class="flex items-center justify-between gap-2"><span class="font-mono text-base font-bold">${esc(r.no)}</span>${badge(r.st)}${adjChip(r)}</span>
    <span class="text-xs text-muted">${esc(r.item ? shortItem(r.item) : "Foto tanpa voucher")}${r.lo ? ` · ${esc(r.lo)}` : ""}${r.gr ? ` · Grup ${esc(r.gr)} · Shift ${esc(r.sh)}` : ""}${r.dup ? ` · <span class="text-st-no">foto ganda ×${r.n}</span>` : ""}${mark(r)}</span>
    ${r.st === "ok" ? `<span class="num text-xs text-muted">${fmt(r.qty ?? 0)} → ${fmt(r.cnt ?? 0)} · tanpa selisih</span>` : `<span class="grid grid-cols-3 gap-2 text-xs"><span><span class="block text-muted">WMS</span><b class="num text-sm">${r.qty == null ? "–" : fmt(r.qty)}</b></span><span><span class="block text-muted">Count</span><b class="num text-sm">${r.cnt == null ? "–" : fmt(r.cnt)}</b></span><span><span class="block text-muted">Selisih</span><b class="num text-sm ${r.d == null ? "" : dcls(r.d)}">${r.d == null ? "–" : sgn(r.d)}</b></span></span>`}</button></li>`).join("")}</ul>
  <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-sm"><span class="tnum text-muted">Menampilkan <b class="text-ink">${fmt((S.pg - 1) * ps + 1)}–${fmt((S.pg - 1) * ps + s.length)}</b> dari <b class="text-ink">${fmt(a.length)}</b> voucher</span>
    <div class="flex flex-wrap items-center gap-2"><select class="inp h-8" data-chg="ps" aria-label="Baris per halaman">${[25, 50, 100, 200].map((n) => `<option value="${n}"${n === ps ? " selected" : ""}>${n} / halaman</option>`).join("")}</select>
    ${pc > 1 ? `${pg("first", "«", S.pg === 1)}${pg("prev", "‹<span class=\"hidden sm:inline\"> Sebelumnya</span>", S.pg === 1)}<span class="num font-semibold">${S.pg} / ${pc}</span>${pg("next", "<span class=\"hidden sm:inline\">Berikutnya </span>›", S.pg === pc)}${pg("last", "»", S.pg === pc)}` : ""}</div></div></div>`;
}

// ------------------------------------------------------------------- drawer

function clearingBlock(r: Row): string {
  const ca = r.ca;
  if (!ca) return "";
  const lead = isLead(S.me), pend = S.clPend[r.no] ?? {}, box = (tone: string, body: string) => `<div class="mt-3 rounded-lg border p-3 text-sm ${tone}" data-clbox>${body}</div>`;
  const pick = (k: "conv" | "fix", val: string, label: string, cur?: string) => `<button class="btn btn-sm${cur === val ? " btn-primary" : ""}" data-act="cl-pick" data-k="${k}" data-v="${val}" aria-pressed="${cur === val}">${label}</button>`;
  const saveBtn = (on: boolean) => `<button class="btn btn-primary btn-sm mt-2 w-full" data-act="cl-save"${on ? "" : " disabled"}>Simpan validasi</button>`;
  const btn = (act: string, label: string, attrs = "") => `<button class="btn btn-sm" data-act="${act}" ${attrs}>${label}</button>`;
  let h = "";
  if (ca.conv) {
    const c = ca.conv;
    h += box(ISSUE_BOX.ok, `<b>Satuan divalidasi</b>: ${esc(convText(c.f))} ${c.scope === "auto" ? `· ${esc(c.by)}` : `· ${c.scope === "i" ? "untuk item ini" : "hanya voucher ini"} oleh ${esc(c.by)}`}.<div class="mt-1 text-ink-2">Sebelumnya ${esc(STATUS_LABEL[c.was.st])}${c.was.d == null ? "" : ` (selisih ${sgn(c.was.d)})`}.</div>${lead ? `<div class="mt-2">${btn("cl-conv-undo", "Batalkan validasi")}</div>` : ""}`);
  }
  if (ca.sat) {
    const s = ca.sat;
    h += box(ISSUE_BOX.warn, `<b>Kemungkinan beda satuan</b>: Qty WMS ${r.qty == null ? "–" : fmt(r.qty)} = count foto ${r.cnt == null ? "–" : fmt(r.cnt)} dengan ${esc(convText(s.f))}.${s.n > 1 ? `<div class="mt-1 text-ink-2">Pola sama di ${s.n} voucher item ini.</div>` : ""}${lead ? `<div class="mt-2 flex flex-wrap gap-2" data-cl="conv">${pick("conv", "v", "Hanya voucher ini", pend.conv)}${r.item ? pick("conv", "i", "Berlaku untuk item ini", pend.conv) : ""}</div>${saveBtn(!!pend.conv)}` : `<div class="mt-1 text-ink-2">Validasi oleh Supervisor.</div>`}`);
  }
  if (ca.fx) {
    h += box(ISSUE_BOX.ok, `<b>Salah ketik divalidasi</b>: voucher ${esc(r.no)} memakai foto bernomor <b class="num">${esc(ca.fx.to)}</b> (oleh ${esc(ca.fx.by)}).${lead ? `<div class="mt-2">${btn("cl-fix-undo", "Batalkan")}</div>` : ""}`);
  }
  if (ca.mr) {
    const m = ca.mr;
    h += box(ISSUE_BOX.warn, `<b>Mungkin salah ketik</b>: ada foto bernomor <b class="num">${esc(m.k)}</b> tanpa voucher (count ${m.cnt == null ? "tak terbaca" : fmt(m.cnt)}). Keyakinan: <b>${m.rank}</b>.${lead ? `<div class="mt-2 flex flex-wrap gap-2" data-cl="fix">${pick("fix", "ok", "Benar, foto " + esc(m.k), pend.fix)}${pick("fix", "no", "Bukan", pend.fix)}</div>${saveBtn(!!pend.fix)}` : `<div class="mt-1 text-ink-2">Validasi oleh Supervisor.</div>`}`);
  }
  return h;
}

export function drawerView(): string {
  const no = S.drawer;
  const r = no ? S.rows.find((x) => x.no === no) : undefined;
  if (!r) return "";
  const n = S.notes[r.no] ?? {};
  const list = tableRows(S.rows, S.me, S.filters, S.notes);
  const i = list.findIndex((x) => x.no === r.no);
  const kv = (l: string, v: string) => `<div class="rounded-lg bg-surface-2 p-2.5"><div class="text-xs text-muted">${l}</div><div class="num mt-0.5 break-words text-sm font-semibold">${v}</div></div>`;
  const tone = r.st === "ok" ? ISSUE_BOX.ok : r.st === "no" ? ISSUE_BOX.err : r.st === "cl" ? ISSUE_BOX.info : ISSUE_BOX.warn;
  return `<div class="flex items-center gap-3 border-b border-line p-4"><div class="min-w-0 flex-1"><h2 id="drTitle" class="font-mono text-lg font-bold">${esc(r.no)}</h2><div class="truncate text-sm text-muted">${esc(r.item || "Foto tanpa voucher")}</div></div><button class="btn btn-sm" data-act="close" aria-label="Tutup">${icon("x")}</button></div>
  <div class="flex-1 overflow-y-auto p-4">
    ${i >= 0 ? `<div class="mb-3 flex items-center justify-between text-sm"><button class="btn btn-sm" data-act="nav" data-d="-1"${i === 0 ? " disabled" : ""}>‹ Sebelumnya</button><span class="num text-muted">${i + 1} dari ${fmt(list.length)}</span><button class="btn btn-sm" data-act="nav" data-d="1"${i === list.length - 1 ? " disabled" : ""}>Berikutnya ›</button></div>` : ""}
    <div class="mb-3 flex flex-wrap gap-2">${badge(r.st)}${adjChip(r)}${n.done ? `<span class="badge bg-st-ok-bg text-st-ok">Sudah dicek</span>` : ""}${wmsChip(r.no)}</div>
    <div class="grid grid-cols-3 gap-2">${kv("Qty WMS", r.qty == null ? "–" : fmt(r.qty))}${kv("Count foto", r.cnt == null ? "–" : fmt(r.cnt))}${kv("Selisih", `<span class="${r.d == null ? "" : dcls(r.d)}">${r.d == null ? "–" : sgn(r.d)}</span>`)}</div>
    ${r.dup ? `<p class="mt-3 text-sm text-muted">Foto ganda ×${r.n} (count: ${esc(r.dup)}), dihitung 1.</p>` : ""}
    <div class="mt-3 flex gap-3 rounded-lg border p-3 text-sm ${tone}">${icon(r.st === "ok" ? "check" : "info", "mt-0.5")}<div class="text-ink"><b>${esc(STATUS_HELP[r.st][0])}</b><div class="mt-1 text-ink-2">${r.st === "ok" ? esc(STATUS_HELP[r.st][1]) : "<b>Tindakan:</b> " + esc(STATUS_HELP[r.st][1])}</div></div></div>
    ${clearingBlock(r)}
    <label class="mt-5 block text-sm font-medium" for="note">${noteRequired(r.st) ? `Alasan clearing <span class="font-normal text-st-no">(wajib)</span>` : "Catatan <span class=\"font-normal text-muted\">(opsional)</span>"}</label>
    <select class="inp mt-1 block w-full" data-chg="quicknote" aria-label="Isi cepat catatan"><option value="">Isi cepat catatan…</option>${QUICK.map((q) => `<option>${q}</option>`).join("")}</select>
    <textarea id="note" rows="3" maxlength="300" class="inp mt-2 block h-auto w-full py-2" aria-required="${noteRequired(r.st)}" aria-invalid="false" aria-describedby="note-err note-count" placeholder="Mis. foto diulang, voucher dikoreksi, dll.">${esc(n.note || "")}</textarea>
    <div class="mt-1 flex items-start justify-between gap-3"><p id="note-err" class="hidden text-xs font-medium text-st-no" role="alert"></p><span id="note-count" class="ml-auto shrink-0 text-xs text-faint" aria-live="off">${(n.note || "").length}/300</span></div>
    ${n.by ? `<p class="mt-1 text-xs text-muted">Terakhir oleh ${esc(n.by)} · ${fDT(n.at || "")}</p>` : ""}
    <details class="mt-5 rounded-lg border border-line"><summary class="tap cursor-pointer px-3 py-2.5 text-sm font-medium">Rincian voucher</summary><dl class="divide-y divide-line border-t border-line text-[13px]">${([["Jumlah foto", String(r.n)], ["Tanggal", r.tgl ? fD(r.tgl) : "–"], ["Grup · Shift", r.gr ? `${esc(r.gr)} · ${esc(r.sh)}` : "–"], ["PIC timbang", esc(r.pic || "–")], ["Mesin", esc(r.mc || "–")], ["No lori", esc(r.lo || "–")], ["Waktu foto", esc(r.ft || "–")], ["Nama foto", esc(r.fn || "–")]] as const).map(([l, v]) => `<div class="flex justify-between gap-4 px-3 py-2"><dt class="shrink-0 text-muted">${l}</dt><dd class="num break-all text-right">${v}</dd></div>`).join("")}</dl></details></div>
  <div class="safe-b grid gap-2 border-t border-line px-4 pt-4">${noteRequired(r.st) ? `<p class="text-center text-xs text-muted">Alasan wajib diisi sebelum menyimpan voucher yang belum sesuai.</p>` : ""}<button class="btn btn-primary h-12 text-base" data-act="save-next">Simpan &amp; berikutnya</button><div class="grid grid-cols-2 gap-2"><button class="btn h-12" data-act="save">Simpan</button>${isLead(S.me) && r.st !== "ok" ? `<button class="btn h-12" data-act="done">${isDone(r, S.notes) ? "Buka kembali" : "Sudah dicek ›"}</button>` : ""}</div></div>`;
}

export function toastView(): string {
  const t = S.toast;
  return t ? `<div class="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[90vw] rounded-md px-4 py-2.5 text-[13px] font-medium shadow-lg md:bottom-4 ${t.kind === "ok" ? "bg-ink text-bg" : "bg-st-no text-white"}" role="status">${esc(t.msg)}</div>` : "";
}

export function skeletonView(): string {
  const b = (c: string) => `<div class="skel ${c}"></div>`;
  return `<div class="mx-auto max-w-[1280px] px-4 py-5" role="status" aria-label="Memuat aplikasi">${b("mb-4 h-6 w-56")}<div class="mb-4 grid grid-cols-2 gap-px lg:grid-cols-4">${b("h-20")}${b("h-20")}${b("h-20")}${b("h-20")}</div>${b("h-64")}</div>`;
}
