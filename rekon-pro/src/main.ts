import "./style.css";
import { loadEngine } from "./engine";
import {
  S, initState, notify, setFilters, setMe, setMode, setQad, setRenderer, importPaste,
  importPhotoFile, importVoucherFile, loadDemoData, resetData, saveNote, toast,
  clCommit, clConvUndo, clFixUndo, clPick,
  SYNC_EVERY_MS, setDateOrder, setUploadMode, clearPending, compareNow, renderPending, setSync, syncNow,
} from "./state";
import { isAppsScriptUrl, parseSheetUrl } from "./sheetSync";
import { NOTE_MAX, validateClearing } from "./validate";
import { currentShift, qadLocked, exportMatrix, inScope, loriTsv, tableRows, toCsv, toTsv, type SortKey } from "./domain";
import { dataView, drawerView, homeView, shell, skeletonView, tableView, toastView, menuPanelView, UIS } from "./ui/views";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel);

let dlgOk: (() => void) | null = null;
function ask(title: string, body: string, ok: string, fn: () => void) {
  dlgOk = fn;
  document.getElementById("dlg")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div id="dlg" class="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-4 sm:items-center" role="alertdialog" aria-modal="true" aria-labelledby="dlgT"><div class="card w-full max-w-sm p-5"><h3 id="dlgT" class="text-base font-semibold">${title}</h3><p class="mt-1 text-sm text-ink-2">${body}</p><div class="mt-5 grid grid-cols-2 gap-2"><button class="btn h-12" data-act="dlg-no">Batal</button><button class="btn btn-primary h-12" data-act="dlg-ok">${ok}</button></div></div></div>`);
  (document.querySelector("#dlg [data-act=dlg-no]") as HTMLElement).focus();
}
function closeDlg() { document.getElementById("dlg")?.remove(); dlgOk = null; }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDlg(); });

function mount() {
  document.body.innerHTML = `<div id="app"></div><div id="scrim" class="fixed inset-0 z-40 bg-black/40" data-act="close"></div>
    <div id="mscrim" class="fixed inset-0 z-40 bg-black/40" data-act="mclose"></div>
    <aside id="mpanel" class="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-xl" role="dialog" aria-modal="true" aria-labelledby="mTitle" aria-hidden="true" tabindex="-1"></aside>
    <aside id="drawer" class="fixed inset-x-0 bottom-0 top-10 z-50 flex flex-col rounded-t-2xl bg-surface md:inset-x-auto md:inset-y-0 md:right-0 md:top-0 md:w-[28rem] md:rounded-none" role="dialog" aria-modal="true" aria-labelledby="drTitle" tabindex="-1"></aside><div id="toast"></div>`;
}

function render() {
  const app = $("#app");
  if (!app) return;
  app.innerHTML = shell(S.view === "data" ? dataView() : homeView());
  renderDrawer();
  renderMenu();
  renderToast();
}

let menuOpen = false;
function renderMenu() {
  const m = $("#mpanel"), sc = $("#mscrim");
  if (!m || !sc) return;
  m.innerHTML = menuPanelView();
  m.classList.toggle("on", menuOpen); sc.classList.toggle("on", menuOpen);
  m.setAttribute("aria-hidden", String(!menuOpen));
}
const setMenu = (open: boolean) => { menuOpen = open; renderMenu(); if (open) $("#mpanel")?.focus({ preventScroll: true }); else document.querySelector<HTMLElement>("[data-act=mopen]")?.focus({ preventScroll: true }); };

function renderDrawer() {
  const d = $("#drawer"), sc = $("#scrim");
  if (!d || !sc) return;
  const open = !!S.drawer && !!S.rows.find((r) => r.no === S.drawer);
  if (open) {
    const keep = d.scrollTop;
    d.innerHTML = drawerView();
    d.scrollTop = keep;
  }
  d.classList.toggle("on", open);
  sc.classList.toggle("on", open);
  d.setAttribute("aria-hidden", String(!open));
  if (!open) d.innerHTML = "";
}

const renderToast = () => { const t = $("#toast"); if (t) t.innerHTML = toastView(); };
const renderList = () => { const l = $("#vList"); if (l) l.innerHTML = tableView(); };
const list = () => tableRows(S.rows, S.me, S.filters, S.notes);

function openDrawer(no: string) {
  S.drawer = no;
  renderDrawer();
  $("#drawer")?.focus({ preventScroll: true });
}
function closeDrawer() { S.drawer = null; renderDrawer(); }
const noteValue = () => ($<HTMLTextAreaElement>("#note")?.value ?? "");

/** Tampilkan hasil validasi pada kolom alasan (teks galat, aria-invalid, penghitung). */
function showNote(v: { ok: boolean; message: string }) {
  const n = $<HTMLTextAreaElement>("#note"), e = $("#note-err"), c = $("#note-count");
  if (e) { e.textContent = v.ok ? "" : v.message; e.classList.toggle("hidden", v.ok); }
  if (n) { n.setAttribute("aria-invalid", String(!v.ok)); n.classList.toggle("!border-st-no", !v.ok); }
  if (c && n) c.textContent = `${n.value.length}/${NOTE_MAX}`;
}

/** Cegah simpan/clearing bila alasan tidak sah: tampilkan sebabnya, fokus ke kolom, jangan menutup detail. */
function guardNote(opts: { reopen?: boolean } = {}): boolean {
  const st = S.rows.find((r) => r.no === S.drawer)?.st ?? "ok";
  const v = validateClearing(st, noteValue(), opts);
  showNote(v);
  if (!v.ok) $<HTMLTextAreaElement>("#note")?.focus(); // pesan sudah tampil di bawah kolom; toast akan menutupi tombol simpan
  return v.ok;
}

async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* lanjut ke cadangan */ }
  const x = document.createElement("textarea");
  x.value = t; document.body.appendChild(x); x.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  x.remove();
  return ok;
}

function download(name: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const scrollToList = () => setTimeout(() => $("#vList")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);

type Handler = (el: HTMLElement) => void | Promise<void>;
const ACT: Record<string, Handler> = {
  demo: () => { loadDemoData(); notify(); },
  reset: () => ask("Reset data voucher & foto?", "Data yang dimuat di perangkat ini akan dihapus. Catatan tetap tersimpan.", "Ya, reset", () => { resetData(); notify(); toast("Data direset"); }),
  "dlg-ok": () => { const f = dlgOk; closeDlg(); f?.(); },
  "dlg-no": () => closeDlg(),
  compare: () => { void compareNow(); },
  "copy-bad": () => { void navigator.clipboard?.writeText(S.bad.join("\n")).then(() => toast(`${S.bad.length} nama disalin`), () => toast("Tidak bisa menyalin. Salin manual dari daftar.", "warn")); },
  "cl-pick": (el) => {
    if (!S.drawer) return;
    clPick(S.drawer, el.dataset.k === "conv" ? "conv" : "fix", String(el.dataset.v));
    // tanpa render ulang supaya catatan yang sedang diketik tidak hilang
    el.closest("[data-cl]")?.querySelectorAll<HTMLElement>("[data-act=cl-pick]").forEach((b) => { const on = b === el; b.classList.toggle("btn-primary", on); b.setAttribute("aria-pressed", String(on)); });
    el.closest("[data-clbox]")?.querySelector<HTMLButtonElement>("[data-act=cl-save]")?.removeAttribute("disabled");
  },
  "cl-save": () => {
    if (!S.drawer) return;
    const no = S.drawer, typed = noteValue().trim();
    if (typed !== (S.notes[no]?.note ?? "").trim()) saveNote(no, typed); // jangan sampai catatan yang sedang diketik hilang
    if (clCommit(no)) notify();
  },
  "cl-conv-undo": () => { if (S.drawer) { clConvUndo(S.drawer); notify(); } },
  "cl-fix-undo": () => { if (S.drawer) { clFixUndo(S.drawer); notify(); } },
  grp: (el) => { setFilters({ gr: S.filters.gr === el.dataset.k ? "all" : String(el.dataset.k), st: "fu" }); S.tab = "list"; S.pg = 1; notify(); },
  "sync-save": () => {
    const v = $<HTMLInputElement>("#sheet-url")?.value ?? "";
    const pin = $<HTMLInputElement>("#sheet-pin")?.value ?? "";
    if (!parseSheetUrl(v) && !isAppsScriptUrl(v)) { toast("Link tidak dikenali. Salin link Google Sheet atau link Apps Script (…/exec).", "warn"); return; }
    if (isAppsScriptUrl(v) && !pin.trim()) { toast("Isi PIN aplikasi untuk sumber Apps Script.", "warn"); return; }
    setSync({ url: v.trim(), pin: pin.trim() }); void compareNow();
  },
  "sync-clear": () => { setSync({ url: "" }); notify(); },
  paste: () => importPaste($<HTMLTextAreaElement>("#paste")?.value ?? ""),
  qadv: (el) => { S.qadView = el.dataset.k === "hist" ? "hist" : "now"; notify(); },
  qadsave: (el) => {
    const key = String(el.dataset.key);
    // Cari pasangan input dari tombol itu sendiri: tabel (desktop) dan kartu (ponsel) sama-sama ada di halaman.
    const inp = el.parentElement?.querySelector<HTMLInputElement>("input[data-qad]");
    if (!inp) return;
    const v = inp.value.replace(/[^\d]/g, "");
    if (v === "") { toast("Isi Qty QAD dulu, lalu ketuk Simpan.", "warn"); inp.focus(); return; }
    if (qadLocked(key, String(S.qad[key] ?? "") !== "", S.me)) { toast("QAD shift lampau yang sudah terisi tidak bisa diubah.", "warn"); return; }
    setQad(key, v); notify();
    const [tgl, sh] = key.split("|");
    toast(S.storeErr ? "QAD tidak bisa disimpan permanen di perangkat ini." : `QAD Shift ${sh} (${tgl.split("-").reverse().join("/")}) tersimpan`, S.storeErr ? "warn" : undefined);
  },
  mopen: () => setMenu(true),
  mclose: () => setMenu(false),
  menu: (el) => {
    if (menuOpen) { menuOpen = false; renderMenu(); }
    const k = String(el.dataset.k);
    if (k === "data") { location.hash = "#/data"; return; }
    S.tab = k as "list" | "sum" | "qad";
    if (S.view !== "home") location.hash = "#/"; else notify();
  },
  vtab: (el) => { S.tab = (el.dataset.k as "list" | "sum" | "qad") ?? "list"; notify(); },
  st: (el) => { setFilters({ st: S.filters.st === el.dataset.k ? "all" : String(el.dataset.k) }); S.tab = "list"; notify(); },
  im: (el) => { S.im = el.dataset.k === "n" ? "n" : "d"; notify(); },
  item: (el) => { setFilters({ item: S.filters.item === el.dataset.item ? "" : String(el.dataset.item) }); S.tab = "list"; notify(); },
  seg: (el) => {
    const st = el.dataset.st;
    setFilters({ dt: String(el.dataset.dt), gr: S.me.role === "shift" ? "all" : String(el.dataset.gr), sh: String(el.dataset.sh), st: st === "all" || S.filters.st === st ? "all" : String(st) });
    S.tab = "list"; notify(); scrollToList();
  },
  clear: (el) => {
    const k = el.dataset.k;
    if (k === "all") setFilters({ dt: "all", gr: "all", sh: "all", st: "all", item: "", q: "" });
    else if (k === "item" || k === "q") setFilters({ [k]: "" });
    else if (k) setFilters({ [k]: "all" });
    notify();
  },
  pg: (el) => {
    const pc = Math.max(1, Math.ceil(list().length / S.ps)), k = el.dataset.k;
    S.pg = k === "first" ? 1 : k === "last" ? pc : S.pg + (k === "next" ? 1 : -1);
    renderList(); $(".overflow-x-auto")?.scrollIntoView({ block: "nearest" });
  },
  open: (el) => openDrawer(String(el.dataset.no)),
  close: closeDrawer,
  nav: (el) => { const l = list(), i = l.findIndex((x) => x.no === S.drawer), n = l[i + Number(el.dataset.d)]; if (n) openDrawer(n.no); },
  save: () => { if (!S.drawer || !guardNote()) return; clCommit(S.drawer); saveNote(S.drawer, noteValue()); S.drawer = null; notify(); toast(S.storeErr ? "Catatan hanya tersimpan sementara: penyimpanan browser bermasalah" : "Catatan disimpan", S.storeErr ? "warn" : "ok"); },
  "save-next": () => {
    if (!S.drawer || !guardNote()) return;
    const l = list(), nx = l[l.findIndex((x) => x.no === S.drawer) + 1];
    clCommit(S.drawer);
    saveNote(S.drawer, noteValue());
    S.drawer = nx ? nx.no : null; notify(); toast("Catatan disimpan");
  },
  done: () => {
    if (!S.drawer) return;
    const cur = S.drawer, l = list(), nx = l[l.findIndex((x) => x.no === cur) + 1], d = !S.notes[cur]?.done;
    if (!guardNote({ reopen: !d })) return;
    saveNote(cur, noteValue(), { done: d });
    S.drawer = d && nx ? nx.no : null; notify(); toast(d ? "Ditandai sudah dicek" : "Dibuka kembali");
  },
  lori: async () => {
    const a = S.rows.filter((r) => r.st === "no" && inScope(r, S.me, S.filters, true));
    if (!a.length) return toast("Semua lori pada filter ini sudah ada fotonya");
    toast((await copyText(loriTsv(a))) ? `${a.length} lori tanpa foto disalin` : "Gagal menyalin", "ok");
  },
  copy: async () => { toast((await copyText(toTsv(exportMatrix(list(), S.notes)))) ? "Hasil disalin, tempel ke Google Sheet / Excel" : "Gagal menyalin"); },
  csv: () => { const m = exportMatrix(list(), S.notes); download("rekon-voucher-foto.csv", toCsv(m), "text/csv;charset=utf-8"); toast(`${m.length - 1} baris diekspor`); },
};

const CHG: Record<string, (el: HTMLInputElement | HTMLSelectElement) => void> = {
  "sync-auto": (el) => { setSync({ on: (el as HTMLInputElement).checked }); notify(); if ((el as HTMLInputElement).checked) void syncNow({ auto: true, busyUi }); },
  qadmiss: (el) => { S.qadMiss = (el as HTMLInputElement).checked; notify(); },
  role: (el) => setMe({ role: el.value as "shift" | "spv" | "admin" }),
  mygroup: (el) => setMe({ group: el.value }),
  mode: (el) => setMode(el.value as "newest" | "last" | "max"),
  clpic: (el) => { S.clPic = el.value; notify(); },
  uploadmode: (el) => setUploadMode(el.value as "merge" | "replace"),
  dateorder: (el) => setDateOrder(el.value as "auto" | "dmy" | "mdy"),
  "file-v": (el) => { const f = (el as HTMLInputElement).files?.[0]; if (f) void importVoucherFile(f); el.value = ""; showNote(validateClearing(S.rows.find((r) => r.no === S.drawer)?.st ?? "ok", noteValue())); },
  "file-f": (el) => { const f = (el as HTMLInputElement).files?.[0]; if (f) void importPhotoFile(f); el.value = ""; },
  dt: (el) => { setFilters({ dt: el.value }); notify(); },
  gr: (el) => { setFilters({ gr: el.value }); notify(); },
  sh: (el) => { setFilters({ sh: el.value }); notify(); },
  sort: (el) => { const [k, d] = el.value.split("|"); setFilters({ sk: k as SortKey, sd: d === "-1" ? -1 : 1 }); notify(); },
  quicknote: (el) => { const n = $<HTMLTextAreaElement>("#note"); if (n && el.value) { n.value = n.value.trim() ? `${n.value.trim()}; ${el.value}` : el.value; n.focus(); } el.value = ""; },
  ps: (el) => { S.ps = Number(el.value); S.pg = 1; renderList(); },
};

function bind() {
  document.addEventListener("toggle", (e) => { const t = e.target as HTMLDetailsElement; if (t.id === "actlog") UIS.log = t.open; }, true);
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    // tutup menu Ekspor bila klik di luar atau memilih salah satu aksinya
    document.querySelectorAll<HTMLDetailsElement>("details.menu[open]").forEach((d) => { if (!d.contains(t) || t.closest("[data-act]")) d.open = false; });
    const el = t.closest<HTMLElement>("[data-act]");
    if (el && ACT[el.dataset.act!]) void ACT[el.dataset.act!](el);
  });
  document.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.dataset?.chg && CHG[t.dataset.chg]) { CHG[t.dataset.chg](t); return; }
    // Kolom cari sengaja tidak render ulang saat blur: itu menelan ketukan pertama pada baris/tombol.
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener("keydown", (e) => {
    const t = e.target as HTMLInputElement;
    if (e.key === "Enter" && t.dataset?.qad) { e.preventDefault(); t.parentElement?.querySelector<HTMLButtonElement>("[data-act=qadsave]")?.click(); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    // validasi langsung saat mengetik alasan: galat hilang begitu sah, penghitung selalu tampil
    if (t.id === "note") { const v = validateClearing(S.rows.find((r) => r.no === S.drawer)?.st ?? "ok", t.value); const shown = !$("#note-err")?.classList.contains("hidden"); showNote(v.ok || shown ? v : { ok: true, message: "" }); return; }
    if (t.dataset?.qad) {
      const d = t.value.replace(/[^\d]/g, ""); if (d !== t.value) t.value = d;
      const b = t.parentElement?.querySelector<HTMLButtonElement>("[data-act=qadsave]");
      if (b) { b.disabled = d === "" || d === t.dataset.saved; b.textContent = d !== "" && d === t.dataset.saved ? "Tersimpan ✓" : "Simpan"; b.classList.toggle("btn-primary", !b.disabled); }
      return;
    }
    if (t.id !== "q") return;
    clearTimeout(timer);
    timer = setTimeout(() => { setFilters({ q: t.value.trim().toUpperCase() }); renderList(); }, 120);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (menuOpen) setMenu(false); else if (S.drawer) closeDrawer(); }
    const row = (e.target as HTMLElement).closest<HTMLElement>("tr[data-act='open']");
    if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDrawer(String(row.dataset.no)); }
  });
  addEventListener("hashchange", () => { S.view = location.hash === "#/data" ? "data" : "home"; S.drawer = null; render(); scrollTo(0, 0); });
}

/** Pengguna sedang mengetik atau membuka detail: jangan gambar ulang halaman. */
const busyUi = () => {
  const a = document.activeElement as HTMLElement | null;
  return !!S.drawer || !!a?.matches?.("input:not([type=checkbox]), textarea, select");
};

async function boot() {
  mount();
  const app = $("#app"); if (app) app.innerHTML = skeletonView();
  const engine = await loadEngine();
  initState(engine);
  if (S.me.role !== "admin" && S.filters.st === "all") S.filters.st = "fu";
  setRenderer(render, renderToast);
  bind();
  render();
  // Pergantian shift (07.00 / 15.00 / 23.00): Rekap QAD dan tampilan peran shift beralih otomatis ke shift/hari kerja baru.
  const sk = () => { const c = currentShift(); return `${c.tgl}|${c.sh}`; };
  let cur = sk();
  const roll = () => { if (sk() !== cur) { cur = sk(); if (S.me.role === "shift") { S.pg = 1; S.drawer = null; } notify(); } };
  setInterval(roll, 30_000);
  // Jam & "x dtk lalu" bergerak tiap detik tanpa render ulang halaman
  const live = () => {
    const now = Date.now();
    document.querySelectorAll<HTMLElement>("[data-clock]").forEach((el) => { el.textContent = new Date(now).toLocaleTimeString("en-GB", { hour12: false }); });
    document.querySelectorAll<HTMLElement>("[data-ago]").forEach((el) => {
      const sec = Math.max(0, Math.round((now - Date.parse(el.dataset.ago || "")) / 1000));
      el.textContent = sec < 60 ? `${sec} dtk lalu` : `${Math.floor(sec / 60)} mnt lalu`;
    });
  };
  setInterval(live, 1_000); live();
  // Refresh otomatis rekap foto tiap menit (hanya saat tab terlihat); susul bila tab baru aktif kembali.
  const tick = () => { if (!document.hidden && S.sync.url && S.sync.on) void syncNow({ auto: true, busyUi }); };
  setInterval(tick, SYNC_EVERY_MS);
  setInterval(() => { if (renderPending && !busyUi()) { clearPending(); notify(); } }, 2_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && S.sync.last && Date.now() - Date.parse(S.sync.last) > SYNC_EVERY_MS) tick(); });
  if (S.sync.url && S.sync.on) void syncNow({ auto: true, busyUi });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) roll(); });
}

boot().catch((e) => {
  console.error(e);
  document.body.innerHTML = `<p style="padding:24px;font-family:sans-serif">Aplikasi gagal dimuat: ${String(e)}. Muat ulang halaman.</p>`;
});
