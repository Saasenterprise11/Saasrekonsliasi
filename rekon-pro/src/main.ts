import "./style.css";
import { loadEngine } from "./engine";
import {
  S, initState, notify, setFilters, setMe, setMode, setQad, setRenderer, importPaste,
  importPhotoFile, importVoucherFile, loadDemoData, resetData, saveNote, toast,
} from "./state";
import { exportMatrix, inScope, loriTsv, qadRecap, tableRows, toCsv, toTsv, type SortKey } from "./domain";
import { dataView, drawerView, homeView, shell, skeletonView, tableView, toastView } from "./ui/views";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel);

let dlgOk: (() => void) | null = null;
function ask(title: string, body: string, ok: string, fn: () => void) {
  dlgOk = fn;
  document.getElementById("dlg")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div id="dlg" class="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-4 sm:items-center" role="alertdialog" aria-modal="true" aria-labelledby="dlgT"><div class="card w-full max-w-sm p-5"><h3 id="dlgT" class="text-base font-semibold">${title}</h3><p class="mt-1 text-sm text-ink-2">${body}</p><div class="mt-5 grid grid-cols-2 gap-2"><button class="btn h-12" data-act="dlg-no">Batal</button><button class="btn btn-primary h-12" data-act="dlg-ok" autofocus>${ok}</button></div></div></div>`);
  (document.querySelector("#dlg [data-act=dlg-no]") as HTMLElement).focus();
}
function closeDlg() { document.getElementById("dlg")?.remove(); dlgOk = null; }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDlg(); });

function mount() {
  document.body.innerHTML = `<div id="app"></div><div id="scrim" class="fixed inset-0 z-40 bg-black/40" data-act="close"></div>
    <aside id="drawer" class="fixed inset-x-0 bottom-0 top-10 z-50 flex flex-col rounded-t-2xl bg-surface md:inset-x-auto md:inset-y-0 md:right-0 md:top-0 md:w-[28rem] md:rounded-none" role="dialog" aria-modal="true" aria-labelledby="drTitle" tabindex="-1"></aside><div id="toast"></div>`;
}

function render() {
  const app = $("#app");
  if (!app) return;
  app.innerHTML = shell(S.view === "data" ? dataView() : homeView());
  renderDrawer();
  renderToast();
}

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
  qadfill: () => {
    const q = qadRecap(S.rows, S.me, S.filters, S.qad).filter((o) => !o.qad);
    q.forEach((o) => setQad(o.key, String(o.wms)));
    notify(); toast(`${q.length} Qty QAD diisi sama dengan WMS`);
  },
  paste: () => importPaste($<HTMLTextAreaElement>("#paste")?.value ?? ""),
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
  save: () => { if (!S.drawer) return; saveNote(S.drawer, noteValue()); S.drawer = null; notify(); toast(S.storeErr ? "Catatan hanya tersimpan sementara: penyimpanan browser bermasalah" : "Catatan disimpan", S.storeErr ? "warn" : "ok"); },
  "save-next": () => {
    if (!S.drawer) return;
    const l = list(), nx = l[l.findIndex((x) => x.no === S.drawer) + 1];
    saveNote(S.drawer, noteValue());
    S.drawer = nx ? nx.no : null; notify(); toast("Catatan disimpan");
  },
  done: () => {
    if (!S.drawer) return;
    const cur = S.drawer, l = list(), nx = l[l.findIndex((x) => x.no === cur) + 1], d = !S.notes[cur]?.done;
    saveNote(cur, noteValue(), { done: d });
    S.drawer = d && nx ? nx.no : null; notify(); toast(d ? "Ditandai sudah dicek" : "Dibuka kembali");
  },
  lori: async () => {
    const a = S.rows.filter((r) => r.st === "no" && inScope(r, S.me, S.filters, true));
    if (!a.length) return toast("Semua lori pada filter ini sudah ada fotonya");
    { const ok = await copyText(loriTsv(a)); toast(ok ? `${a.length} lori tanpa foto disalin` : "Gagal menyalin. Coba lagi", ok ? "ok" : "warn"); }
  },
  copy: async () => { toast((await copyText(toTsv(exportMatrix(list(), S.notes)))) ? "Hasil disalin, tempel ke Google Sheet / Excel" : "Gagal menyalin"); },
  csv: () => { const m = exportMatrix(list(), S.notes); download("rekon-voucher-foto.csv", toCsv(m), "text/csv;charset=utf-8"); toast(`${m.length - 1} baris diekspor`); },
};

const CHG: Record<string, (el: HTMLInputElement | HTMLSelectElement) => void> = {
  role: (el) => setMe({ role: el.value as "shift" | "spv" | "admin" }),
  mygroup: (el) => setMe({ group: el.value }),
  reason: (el) => { const n = document.getElementById("note") as HTMLTextAreaElement | null; if (n && el.value) { n.value = n.value ? `${n.value.trim()}. ${el.value}` : el.value; n.focus(); } el.value = ""; },
  mode: (el) => setMode(el.value as "last" | "max"),
  "file-v": (el) => { const f = (el as HTMLInputElement).files?.[0]; if (f) void importVoucherFile(f); el.value = ""; },
  "file-f": (el) => { const f = (el as HTMLInputElement).files?.[0]; if (f) void importPhotoFile(f); el.value = ""; },
  dt: (el) => { setFilters({ dt: el.value }); notify(); },
  gr: (el) => { setFilters({ gr: el.value }); notify(); },
  sh: (el) => { setFilters({ sh: el.value }); notify(); },
  sort: (el) => { const [k, d] = el.value.split("|"); setFilters({ sk: k as SortKey, sd: d === "-1" ? -1 : 1 }); notify(); },
  ps: (el) => { S.ps = Number(el.value); S.pg = 1; renderList(); },
};

function bind() {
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
    if (t.dataset?.qad) { setQad(t.dataset.qad, t.value); notify(); return; }
    if (t.id === "q") notify(); // sinkronkan chip filter setelah selesai mengetik
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id !== "q") return;
    clearTimeout(timer);
    timer = setTimeout(() => { setFilters({ q: t.value.trim().toUpperCase() }); renderList(); }, 120);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.drawer) closeDrawer();
    const row = (e.target as HTMLElement).closest<HTMLElement>("tr[data-act='open']");
    if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDrawer(String(row.dataset.no)); }
  });
  addEventListener("hashchange", () => { S.view = location.hash === "#/data" ? "data" : "home"; S.drawer = null; render(); scrollTo(0, 0); });
}

async function boot() {
  mount();
  const app = $("#app"); if (app) app.innerHTML = skeletonView();
  const engine = await loadEngine();
  initState(engine);
  setRenderer(render, renderToast);
  bind();
  render();
}

boot().catch((e) => {
  console.error(e);
  document.body.innerHTML = `<p style="padding:24px;font-family:sans-serif">Aplikasi gagal dimuat: ${String(e)}. Muat ulang halaman.</p>`;
});
