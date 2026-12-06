/** Tampilan sebagai string HTML (Tailwind). Semua teks dari data di-escape. */
import type { Issue, Row, Status } from "../engine/types";
import {
  GROUPS, ROLE_LABEL, STATUS_HELP, STATUS_KEYS, STATUS_LABEL, type Role,
  groupShift, isDone, isLead, itemStats, kpis, qadRecap, tableRows,
} from "../domain";
import { S } from "../state";
import { dcls, esc, fD, fDT, fmt, icon, pctS, sgn, shortItem } from "./format";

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

export const badge = (st: Status) => `<span class="badge ${BADGE[st]}">${STATUS_LABEL[st]}</span>`;

export function issues(list: Issue[]): string {
  return list
    .map((i) => `<div class="flex gap-3 rounded-lg border p-3 text-sm ${ISSUE_BOX[i.lv]}" role="${i.lv === "err" ? "alert" : "status"}">
      ${icon(i.lv === "ok" ? "check" : i.lv === "info" ? "info" : "alert", "mt-0.5 size-4")}
      <div class="min-w-0 text-ink"><b>${esc(i.t)}</b><div class="text-ink-2">${esc(i.d)}</div>${i.fx ? `<div class="mt-1 text-muted"><b>Solusi:</b> ${esc(i.fx)}</div>` : ""}</div></div>`)
    .join("");
}

const pageHead = (title: string, sub: string, actions = "") =>
  `<div class="mb-5 flex flex-wrap items-end justify-between gap-3"><div class="min-w-0"><h1 class="text-lg font-bold tracking-tight sm:text-xl">${title}</h1><p class="mt-0.5 text-sm text-muted">${sub}</p></div><div class="flex flex-wrap gap-2">${actions}</div></div>`;

const panel = (title: string, sub: string, body: string, right = "") =>
  `<section class="card"><div class="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3"><div><h3 class="text-sm font-semibold">${title}</h3><p class="text-xs text-muted">${sub}</p></div>${right}</div><div class="p-4">${body}</div></section>`;

// ------------------------------------------------------------------- header

export function header(): string {
  const { me, engine, view } = S;
  const nav = (id: "home" | "data", label: string) =>
    `<a href="#/${id === "home" ? "" : "data"}" class="tap rounded-lg px-3 py-1.5 text-sm font-medium ${view === id ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"}" ${view === id ? 'aria-current="page"' : ""}>${label}</a>`;
  const wasm = engine.kind === "rust-wasm";
  return `<header class="safe-t sticky top-0 z-30 border-b border-white/10 text-white shadow-md" style="background:linear-gradient(90deg,var(--nav-a),var(--nav-b))">
    <div class="mx-auto flex max-w-7xl items-center gap-x-4 px-4 py-2">
      <a href="#/" class="tap flex items-center gap-2 font-bold tracking-tight"><span class="grid size-8 place-items-center rounded-lg text-sm text-white shadow" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)">R</span><span>REKON</span></a>
      <nav class="hidden gap-1 md:flex" aria-label="Menu utama">${nav("home", "Rekonsiliasi")}${nav("data", "Data")}</nav>
      <div class="ml-auto flex items-center gap-2">
        <span class="hidden items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-xs text-slate-300 sm:inline-flex" title="Mesin perhitungan yang aktif">${icon("chip", "size-3.5")}${wasm ? `Rust · WASM v${esc(engine.version)}` : "TypeScript (cadangan)"}</span>
        <label class="sr-only" for="role">Peran</label>
        <select id="role" class="hdr-inp" data-chg="role">${(Object.keys(ROLE_LABEL) as Role[]).map((r) => `<option value="${r}"${r === me.role ? " selected" : ""}>${ROLE_LABEL[r]}</option>`).join("")}</select>
        ${me.role === "shift" ? `<label class="sr-only" for="grp">Grup</label><select id="grp" class="hdr-inp" data-chg="mygroup">${GROUPS.map((g) => `<option value="${g}"${g === me.group ? " selected" : ""}>Grup ${g}</option>`).join("")}</select>` : ""}
      </div>
    </div></header>`;
}

// --------------------------------------------------------------------- data

export function dataView(): string {
  const dz = (id: string, ok: boolean, title: string, a: string, b: string) =>
    `<label for="${id}" class="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-4 transition hover:bg-hover ${ok ? "border-st-ok/50 bg-st-ok-bg/40" : "border-line-strong"}">
      <span class="grid size-10 shrink-0 place-items-center rounded-lg ${ok ? "bg-st-ok-bg text-st-ok" : "bg-hover text-muted"}">${icon(ok ? "check" : "file", "size-5")}</span>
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
    `<button class="btn" data-act="demo">Muat data contoh</button>${S.v.length || S.f.length ? `<button class="btn btn-danger" data-act="reset">${icon("trash")}Reset data</button>` : ""}`)}
  <div class="card p-4">
    <div class="grid gap-3 sm:grid-cols-2">
      ${dz("fv", S.v.length > 0, "Laporan Voucher", `${fmt(S.v.length)} voucher dimuat`, "Pilih file .xlsx dari WMS")}
      ${dz("ff", S.f.length > 0, "Rekap Foto", `${fmt(S.f.length)} baris foto dimuat`, "Pilih .xlsx / .csv (Nama Foto, Total Count)")}
    </div>
    <input id="fv" type="file" accept=".xlsx,.xls,.csv" hidden data-chg="file-v"><input id="ff" type="file" accept=".xlsx,.xls,.csv" hidden data-chg="file-f">
    ${S.busy ? `<p class="mt-3 flex items-center gap-2 text-sm text-muted" role="status"><span class="spin"></span>Membaca file…</p>` : ""}
    <details class="mt-4 rounded-lg border border-line p-3"><summary class="cursor-pointer text-sm font-medium">Atau tempel dari Google Sheet</summary>
      <p class="mt-2 text-xs text-muted">Salin kolom A:C sheet REKAP (Nama Foto, Total Count, Tanggal Foto).</p>
      <textarea id="paste" rows="4" class="inp my-2 block h-auto w-full py-2 font-mono text-xs" placeholder="Tempel di sini"></textarea>
      <button class="btn btn-primary" data-act="paste">Proses tempelan</button></details>
    <div class="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted">Foto ganda (mis. 4033996 dan 4033996(1)) dihitung 1, pakai count
      <select class="inp h-8" data-chg="mode" aria-label="Aturan foto ganda"><option value="last"${S.md === "last" ? " selected" : ""}>terakhir difoto</option><option value="max"${S.md === "max" ? " selected" : ""}>terbesar</option></select></div>
    ${list.length ? `<div class="mt-4 grid gap-2">${issues(list)}</div>` : ""}
    ${ready ? `<h2 class="mb-2 mt-5 text-sm font-semibold">Pemeriksaan data</h2><div class="grid gap-2">${S.checks.length ? issues(S.checks) : issues([{ lv: "ok", t: "Data lolos semua pemeriksaan", d: "Tidak ada masalah ditemukan pada voucher maupun foto.", fx: "" }])}</div>
      <a class="btn btn-primary mt-4" href="#/">Lihat hasil rekonsiliasi</a>` : ""}
  </div>`;
}

// --------------------------------------------------------------------- home

const STATUS_BTN = (on: boolean) =>
  `tap inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-hover ${on ? "bg-brand-50 font-semibold" : ""}`;

export function homeView(): string {
  const { me, rows, filters: f, notes } = S;
  const ready = S.v.length && S.f.length;
  const actions = `<a class="btn btn-primary" href="#/data">${icon("dl")}Import data</a>` +
    (ready ? `<button class="btn" data-act="lori">${icon("file")}Lori tanpa foto</button><button class="btn" data-act="copy">${icon("copy")}Salin hasil</button>${isLead(me) ? `<button class="btn" data-act="csv">${icon("dl")}Ekspor CSV</button>` : ""}` : "");
  let h = pageHead("Rekonsiliasi voucher",
    me.role === "shift" ? `Voucher Grup ${esc(me.group)}: qty WMS dibandingkan hasil counting foto.` : "Qty voucher WMS dibandingkan hasil counting foto, per grup, shift, dan tanggal.", actions);

  if (!ready) {
    return h + `<div class="card grid place-items-center gap-2 p-10 text-center text-sm text-muted">${icon("file", "size-8")}<b class="text-ink">Data belum dimuat</b>Muat laporan voucher dan rekap foto di menu <a class="font-semibold text-brand" href="#/data">Data</a>.</div>`;
  }

  h += `<div class="mb-4 flex flex-wrap items-center gap-2 text-sm">${S.demo ? `<span class="badge bg-st-wl-bg text-st-wl">DATA CONTOH</span><span class="text-muted">Bukan data asli. Import file voucher dan foto untuk mulai bekerja.</span>` : `<span class="badge bg-st-ok-bg text-st-ok">Data aktif</span>`}
    <span class="text-muted num">${fmt(S.v.length)} voucher · ${fmt(S.f.length)} foto${S.at ? ` · dimuat ${fDT(S.at)}` : ""}</span></div>`;

  // filter aktif
  const chips: [string, string][] = [];
  if (f.dt !== "all") chips.push(["dt", "Tgl " + fD(f.dt)]);
  if (f.gr !== "all") chips.push(["gr", "Grup " + f.gr]);
  if (f.sh !== "all") chips.push(["sh", "Shift " + f.sh]);
  if (f.st !== "all") chips.push(["st", f.st === "fu" ? "Perlu tindak lanjut" : f.st === "dup" ? "Foto ganda" : STATUS_LABEL[f.st as Status]]);
  if (f.item) chips.push(["item", shortItem(f.item)]);
  if (f.q) chips.push(["q", "Cari " + f.q]);
  if (chips.length) {
    h += `<div class="mb-4 flex flex-wrap items-center gap-2 text-sm"><span class="text-muted">Filter aktif:</span>${chips.map(([k, l]) => `<button class="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs hover:bg-hover" data-act="clear" data-k="${k}">${esc(l)} ✕</button>`).join("")}<button class="btn btn-sm" data-act="clear" data-k="all">Reset semua</button></div>`;
  }
  const warnN = S.checks.filter((i) => i.lv !== "ok").length + (S.storeErr ? 1 : 0);
  if (warnN) h += `<a href="#/data" class="mb-4 flex gap-3 rounded-lg border p-3 text-sm ${ISSUE_BOX.warn}">${icon("alert", "mt-0.5")}<div class="text-ink"><b>${warnN} peringatan pada data</b><div class="text-ink-2">Ketuk untuk melihat penjelasan dan cara memperbaikinya.</div></div></a>`;

  const K = kpis(rows, me, f, notes);
  const kpi = (label: string, val: string, sub: string, act = "", k = "") =>
    `<${act ? "button" : "div"} class="card card-kpi flex flex-col items-start justify-start p-4 text-left ${act ? "transition hover:bg-hover" : ""}" ${act ? `data-act="${act}" data-k="${k}"` : ""}><div class="text-xs font-medium text-muted">${label}</div><div class="num mt-1 text-xl font-bold sm:text-2xl">${val}</div><div class="mt-1 text-xs text-muted">${sub}</div></${act ? "button" : "div"}>`;
  h += `<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
    ${kpi("Tingkat kesesuaian", pctS(K.pct), `${fmt(K.ok)} dari ${fmt(K.total)} voucher sesuai`, "st", "ok")}
    ${kpi("Voucher / Foto", `${fmt(K.total)} / ${fmt(K.withPhoto)}`, K.total - K.withPhoto ? `<span class="text-st-no">${fmt(K.total - K.withPhoto)} voucher belum ada foto</span>` : "Semua voucher ada foto", "st", "no")}
    ${kpi("Qty WMS → Count foto", `${fmt(K.qty)}<span class="text-base font-medium text-muted"> → ${fmt(K.count)}</span>`, `<span class="num ${dcls(K.selisih)}">Selisih ${sgn(K.selisih)}</span> · tanpa foto ${fmt(K.noPhotoQty)}`)}
    ${kpi("Perlu tindak lanjut", `<span class="${K.followUp ? "text-st-no" : ""}">${fmt(K.followUp)}</span>`, `${fmt(K.checked)} sudah dicek`, "st", "fu")}</div>`;

  // komposisi status + item
  const legend = STATUS_KEYS.filter((k) => K.byStatus[k]).map((k) => `<button class="${STATUS_BTN(f.st === k)}" data-act="st" data-k="${k}"><i class="size-2.5 rounded-full ${FILL[k]}"></i>${STATUS_LABEL[k]}<span class="num text-muted">${fmt(K.byStatus[k])}</span></button>`).join("");
  const bar = K.scopeSize ? STATUS_KEYS.filter((k) => K.byStatus[k]).map((k) => `<button class="${FILL[k]} h-full ${f.st !== "all" && f.st !== k ? "opacity-30" : ""}" style="flex:${K.byStatus[k]}" data-act="st" data-k="${k}" title="${STATUS_LABEL[k]}: ${fmt(K.byStatus[k])}" aria-label="${STATUS_LABEL[k]}: ${fmt(K.byStatus[k])}"></button>`).join("") : "";
  const items = itemStats(rows, me, f, S.im);
  const mx = Math.max(1, ...items.map((o) => Math.abs(S.im === "d" ? o.d : o.n)));
  const itemBody = items.length ? items.map((o) => {
    const v = S.im === "d" ? o.d : o.n, w = Math.round((Math.abs(v) / mx) * 100);
    return `<button class="tap flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-hover ${f.item === o.item ? "bg-brand-50" : ""}" data-act="item" data-item="${esc(o.item)}" title="${esc(shortItem(o.item))}"><span class="w-28 shrink-0 truncate sm:w-40">${esc(shortItem(o.item))}</span><span class="h-2 flex-1 overflow-hidden rounded-full bg-hover"><i class="block h-full rounded-full ${S.im === "d" ? (v < 0 ? "bg-st-no" : "bg-st-cl") : "bg-st-wl"}" style="width:${w}%"></i></span><b class="num w-14 text-right sm:w-16 ${S.im === "d" ? dcls(v) : ""}">${S.im === "d" ? sgn(v) : v}</b></button>`;
  }).join("") : `<p class="text-sm text-muted">Tidak ada selisih pada filter ini.</p>`;
  h += `<div class="mb-4 grid gap-4 lg:grid-cols-2">
    ${panel("Komposisi status", "Ketuk segmen atau legenda untuk memfilter", `<div class="mb-3 flex h-10 overflow-hidden rounded-full bg-hover lg:h-4">${bar}</div><div class="flex flex-wrap gap-1">${legend}</div>`)}
    ${panel("Item dengan selisih terbesar", "Ketuk baris untuk fokus ke satu item", `<div class="grid gap-0.5">${itemBody}</div>`,
      `<div class="seg"><button class="${S.im === "d" ? "on" : ""}" data-act="im" data-k="d">Selisih qty</button><button class="${S.im === "n" ? "on" : ""}" data-act="im" data-k="n">Voucher bermasalah</button></div>`)}</div>`;

  // per grup & shift
  const gs = groupShift(rows, me, f);
  h += `<div class="mb-4">${panel("Per grup &amp; shift", "Ketuk nama untuk memfilter, ketuk warna untuk memfilter status", `<div class="grid gap-2">${gs.map((g) => {
    const on = f.dt === g.tgl && f.gr === g.gr && f.sh === g.sh;
    const at = `data-act="seg" data-dt="${esc(g.tgl)}" data-gr="${esc(g.gr)}" data-sh="${esc(g.sh)}"`;
    return `<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-lg px-2 py-2 sm:grid-cols-[11rem_minmax(0,1fr)_5rem] ${on ? "bg-brand-50" : ""}"><button class="min-h-11 text-left text-sm sm:min-h-0" ${at} data-st="all"><b>Grup ${esc(g.gr)} · Shift ${esc(g.sh)}</b><span class="block text-xs text-muted">${fD(g.tgl)} · foto ${g.withPhoto}/${g.total}</span></button>
      <b class="num text-right text-sm sm:col-start-3 sm:row-start-1 ${dcls(g.selisih)}" title="Selisih count − WMS">${sgn(g.selisih)}</b>
      <div class="col-span-2 flex h-10 overflow-hidden rounded bg-hover sm:col-span-1 sm:col-start-2 sm:row-start-1 lg:h-5 [&>button]:min-h-0 sm:[&>button]:min-h-0">${STATUS_KEYS.filter((x) => g.byStatus[x]).map((x) => `<button class="${FILL[x]} h-full min-w-1 text-[10px] font-semibold text-white ${on && f.st !== "all" && f.st !== x ? "opacity-30" : ""}" style="flex:${g.byStatus[x]}" ${at} data-st="${x}" aria-label="Grup ${esc(g.gr)} Shift ${esc(g.sh)} ${STATUS_LABEL[x]}: ${g.byStatus[x]}" title="Grup ${esc(g.gr)} · Shift ${esc(g.sh)} · ${STATUS_LABEL[x]}: ${g.byStatus[x]}">${(g.byStatus[x] as number) / g.total > 0.08 ? g.byStatus[x] : ""}</button>`).join("")}</div></div>`;
  }).join("") || `<p class="text-sm text-muted">Belum ada data.</p>`}</div>`)}</div>`;

  // rekap QAD
  const qr = qadRecap(rows, me, f, S.qad);
  const QB: Record<string, string> = { "Belum diisi": "bg-st-ocr-bg text-st-ocr", OK: "bg-st-ok-bg text-st-ok", Selisih: "bg-st-no-bg text-st-no" };
  const qadInput = (o: (typeof qr)[number], cls: string) => isLead(me)
    ? `<input class="inp num text-right ${cls}" inputmode="numeric" data-qad="${esc(o.key)}" value="${esc(o.qad)}" placeholder="isi QAD" aria-label="Qty QAD ${esc(o.key)}">`
    : `<span class="num">${o.qad ? fmt(+o.qad) : "–"}</span>`;
  h += `<section class="card mb-4 overflow-hidden"><div class="border-b border-line px-4 py-3"><h3 class="text-sm font-semibold">Rekap per tanggal &amp; shift</h3><p class="text-xs text-muted">Qty WMS, Counthings, dan Qty QAD. Status OK bila ketiganya sama.</p></div>
    <div class="hidden overflow-x-auto md:block"><table class="w-full"><thead><tr><th>Tanggal</th><th>Shift</th><th class="text-right">Qty WMS</th><th class="text-right">Qty Counthings</th><th class="text-right">Qty QAD</th><th class="text-right">Abnormal</th><th>Status</th></tr></thead><tbody>
    ${qr.map((o) => `<tr><td class="whitespace-nowrap font-medium">${fD(o.tgl)}</td><td>${esc(o.sh)}</td><td class="num text-right">${fmt(o.wms)}</td><td class="num text-right">${fmt(o.cnt)}</td>
      <td class="text-right">${qadInput(o, "w-28")}</td>
      <td class="num text-right ${o.abnormal ? "text-st-no" : ""}">${o.abnormal ? fmt(o.abnormal) : "–"}</td><td><span class="badge ${QB[o.status]}">${o.status}</span></td></tr>`).join("") || `<tr><td colspan="7" class="text-muted">Belum ada data.</td></tr>`}
    </tbody></table></div>
    <div class="divide-y divide-line md:hidden">${qr.map((o) => `<div class="grid gap-2 p-3"><div class="flex items-center justify-between gap-2"><b class="text-sm">${fD(o.tgl)} · Shift ${esc(o.sh)}</b><span class="badge ${QB[o.status]}">${o.status}</span></div>
      <dl class="grid grid-cols-3 gap-2 text-xs"><div><dt class="text-muted">Qty WMS</dt><dd class="num text-sm font-semibold">${fmt(o.wms)}</dd></div><div><dt class="text-muted">Counthings</dt><dd class="num text-sm font-semibold">${fmt(o.cnt)}</dd></div><div><dt class="text-muted">Abnormal</dt><dd class="num text-sm font-semibold ${o.abnormal ? "text-st-no" : ""}">${o.abnormal ? fmt(o.abnormal) : "–"}</dd></div></dl>
      <label class="flex items-center justify-between gap-3 text-xs text-muted">Qty QAD ${qadInput(o, "w-40")}</label></div>`).join("") || `<p class="p-4 text-sm text-muted">Belum ada data.</p>`}</div></section>`;

  // tab, toolbar, tabel
  const T: [string, string, number][] = [["all", "Semua", K.scopeSize], ["fu", "Perlu tindak lanjut", K.followUp], ["ok", "Sesuai", K.byStatus.ok], ["no", "Tidak ada foto", K.byStatus.no], ["cl", "Counthings lebih", K.byStatus.cl], ["wl", "Counthings kurang", K.byStatus.wl]];
  if (K.byStatus.ocr) T.push(["ocr", "OCR gagal", K.byStatus.ocr]);
  if (K.byStatus.or) T.push(["or", "Foto tanpa voucher", K.byStatus.or]);
  const dn = tableRows(rows, me, { ...f, st: "dup", q: "" }, notes).length;
  if (dn) T.push(["dup", "Foto ganda", dn]);
  const base = S.v.filter((v) => me.role !== "shift" || v.gr === me.group);
  const ds = [...new Set(base.map((v) => v.tgl))].sort();
  const shs = [...new Set(base.map((v) => v.sh))].sort();
  const sortKey = `${f.sk}|${f.sd}`;
  h += `<details class="card mb-3 p-3 text-sm"><summary class="cursor-pointer font-medium">Panduan: arti setiap status dan tindakan</summary><div class="mt-3 grid gap-2">${STATUS_KEYS.map((k) => `<div class="flex items-start gap-3">${badge(k)}<div class="text-ink-2">${esc(STATUS_HELP[k][0])} <b>${esc(STATUS_HELP[k][1])}</b></div></div>`).join("")}</div></details>
  <div class="no-sb -mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Status">${T.map(([k, l, n]) => `<button role="tab" aria-selected="${f.st === k}" class="flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${f.st === k ? "bg-brand-50 font-semibold text-brand" : "text-ink-2 hover:bg-hover"}" data-act="st" data-k="${k}">${l}<span class="num rounded-full bg-hover px-1.5 text-xs text-muted">${fmt(n)}</span></button>`).join("")}</div>
  <div class="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
    <div class="relative col-span-2 min-w-52 sm:flex-1"><span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint">${icon("search")}</span><input id="q" class="inp w-full pl-9 uppercase placeholder:normal-case" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Cari no voucher atau no lori" value="${esc(f.q)}" aria-label="Cari"></div>
    <select class="inp w-full sm:w-auto" data-chg="dt" aria-label="Tanggal"><option value="all">Semua tanggal</option>${ds.map((d) => `<option value="${esc(d)}"${d === f.dt ? " selected" : ""}>${fD(d)}</option>`).join("")}</select>
    ${isLead(me) ? `<select class="inp w-full sm:w-auto" data-chg="gr" aria-label="Grup"><option value="all">Semua grup</option>${GROUPS.map((g) => `<option value="${g}"${g === f.gr ? " selected" : ""}>Grup ${g}</option>`).join("")}</select>` : ""}
    <select class="inp w-full sm:w-auto" data-chg="sh" aria-label="Shift"><option value="all">Semua shift</option>${shs.map((s) => `<option value="${esc(s)}"${s === f.sh ? " selected" : ""}>Shift ${esc(s)}</option>`).join("")}</select>
    <select class="inp col-span-2 w-full sm:col-span-1 sm:w-auto" data-chg="sort" aria-label="Urutan">${([["no|1", "Urut: No voucher"], ["d|1", "Urut: Counthings kurang dulu"], ["d|-1", "Urut: Counthings lebih dulu"], ["qty|-1", "Urut: Qty terbesar"]] as const).map(([v, l]) => `<option value="${v}"${v === sortKey ? " selected" : ""}>${l}</option>`).join("")}</select></div>
  <div id="vList">${tableView()}</div>`;
  return h;
}

export function tableView(): string {
  const { me, rows, filters: f, notes, ps } = S;
  const a = tableRows(rows, me, f, notes);
  const pc = Math.max(1, Math.ceil(a.length / ps));
  if (S.pg > pc) S.pg = pc;
  if (S.pg < 1) S.pg = 1;
  if (!a.length) return `<div class="card grid place-items-center gap-2 p-10 text-center text-sm text-muted">${icon("search", "size-8")}<b class="text-ink">Tidak ada data</b>Coba ubah filter atau kata kunci.</div>`;
  const s = a.slice((S.pg - 1) * ps, S.pg * ps);
  const mark = (r: Row) => (notes[r.no]?.done ? ` · <span class="text-st-ok">✓ sudah dicek</span>` : notes[r.no]?.note ? " · catatan" : "");
  const pg = (k: string, label: string, dis: boolean) => `<button class="btn btn-sm" data-act="pg" data-k="${k}"${dis ? " disabled" : ""}>${label}</button>`;
  return `<div class="card overflow-hidden"><div class="hidden overflow-x-auto md:block"><table class="w-full"><thead><tr><th>Voucher</th><th>No Lori</th><th class="hidden lg:table-cell">PIC</th><th class="hidden lg:table-cell">Tanggal</th><th class="hidden lg:table-cell">Grup · Shift</th><th class="text-right">WMS</th><th class="text-right">Count</th><th class="text-right">Selisih</th><th>Keterangan</th></tr></thead><tbody>
  ${s.map((r) => `<tr class="cursor-pointer hover:bg-hover" tabindex="0" data-act="open" data-no="${esc(r.no)}"><td><div class="font-mono font-semibold">${esc(r.no)}</div><div class="max-w-64 truncate text-xs text-muted">${esc(r.item ? shortItem(r.item) : "Foto tanpa voucher")}${r.dup ? ` · <span class="text-st-no">foto ganda ×${r.n}</span>` : ""}${mark(r)}</div></td>
    <td class="font-mono">${r.lo ? esc(r.lo) : "–"}</td><td class="hidden font-mono lg:table-cell">${r.pic ? esc(r.pic) : "–"}</td><td class="num hidden whitespace-nowrap lg:table-cell">${r.tgl ? fD(r.tgl) : "–"}</td><td class="hidden lg:table-cell">${r.gr ? `${esc(r.gr)} · ${esc(r.sh)}` : "–"}</td>
    <td class="num text-right">${r.qty == null ? "–" : fmt(r.qty)}</td><td class="num text-right">${r.cnt == null ? "–" : fmt(r.cnt)}</td><td class="num text-right ${r.d == null ? "" : dcls(r.d)}">${r.d == null ? "–" : sgn(r.d)}</td><td>${badge(r.st)}</td></tr>`).join("")}
  </tbody></table></div>
  <ul class="divide-y divide-line md:hidden">${s.map((r) => `<li><button class="grid w-full gap-1.5 p-3 text-left active:bg-hover" data-act="open" data-no="${esc(r.no)}">
    <span class="flex items-center justify-between gap-2"><span class="font-mono text-base font-bold">${esc(r.no)}</span>${badge(r.st)}</span>
    <span class="text-xs text-muted">${esc(r.item ? shortItem(r.item) : "Foto tanpa voucher")}${r.lo ? ` · ${esc(r.lo)}` : ""}${r.gr ? ` · Grup ${esc(r.gr)} · Shift ${esc(r.sh)}` : ""}${r.dup ? ` · <span class="text-st-no">foto ganda ×${r.n}</span>` : ""}${mark(r)}</span>
    <span class="grid grid-cols-3 gap-2 text-xs"><span><span class="block text-muted">WMS</span><b class="num text-sm">${r.qty == null ? "–" : fmt(r.qty)}</b></span><span><span class="block text-muted">Count</span><b class="num text-sm">${r.cnt == null ? "–" : fmt(r.cnt)}</b></span><span><span class="block text-muted">Selisih</span><b class="num text-sm ${r.d == null ? "" : dcls(r.d)}">${r.d == null ? "–" : sgn(r.d)}</b></span></span></button></li>`).join("")}</ul>
  <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-sm"><span class="num text-muted">Menampilkan <b class="text-ink">${fmt((S.pg - 1) * ps + 1)}–${fmt((S.pg - 1) * ps + s.length)}</b> dari <b class="text-ink">${fmt(a.length)}</b> voucher</span>
    <div class="flex flex-wrap items-center gap-2"><select class="inp h-8" data-chg="ps" aria-label="Baris per halaman">${[25, 50, 100, 200].map((n) => `<option value="${n}"${n === ps ? " selected" : ""}>${n} / halaman</option>`).join("")}</select>
    ${pc > 1 ? `${pg("first", "«", S.pg === 1)}${pg("prev", "‹ Sebelumnya", S.pg === 1)}<span class="num font-semibold">${S.pg} / ${pc}</span>${pg("next", "Berikutnya ›", S.pg === pc)}${pg("last", "»", S.pg === pc)}` : ""}</div></div></div>`;
}

// ------------------------------------------------------------------- drawer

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
    <div class="mb-3 flex gap-2">${badge(r.st)}${n.done ? `<span class="badge bg-st-ok-bg text-st-ok">Sudah dicek</span>` : ""}</div>
    <div class="grid grid-cols-2 gap-2">${kv("Qty WMS", r.qty == null ? "–" : fmt(r.qty))}${kv("Count foto", r.cnt == null ? "–" : fmt(r.cnt))}${kv("Selisih", `<span class="${r.d == null ? "" : dcls(r.d)}">${r.d == null ? "–" : sgn(r.d)}</span>`)}${kv("Jumlah foto", String(r.n))}
      ${kv("Tanggal", r.tgl ? fD(r.tgl) : "–")}${kv("Grup · Shift", r.gr ? `${esc(r.gr)} · ${esc(r.sh)}` : "–")}${kv("PIC timbang", esc(r.pic || "–"))}${kv("Mesin", esc(r.mc || "–"))}${kv("No lori", esc(r.lo || "–"))}${kv("Waktu foto", esc(r.ft || "–"))}</div>
    ${kv("Nama foto", esc(r.fn || "–")).replace("rounded-lg", "mt-2 rounded-lg")}
    ${r.dup ? `<p class="mt-3 text-sm text-muted">Foto ganda ×${r.n} (count: ${esc(r.dup)}), dihitung 1.</p>` : ""}
    <div class="mt-4 flex gap-3 rounded-lg border p-3 text-sm ${tone}">${icon(r.st === "ok" ? "check" : "info", "mt-0.5")}<div class="text-ink"><b>${esc(STATUS_HELP[r.st][0])}</b><div class="mt-1 text-ink-2">${r.st === "ok" ? esc(STATUS_HELP[r.st][1]) : "<b>Tindakan:</b> " + esc(STATUS_HELP[r.st][1])}</div></div></div>
    <label class="mt-4 block text-sm font-medium" for="note">Catatan / penjelasan selisih</label>
    <textarea id="note" rows="3" class="inp mt-1 block h-auto w-full py-2" placeholder="Mis. foto diulang, voucher dikoreksi, dll.">${esc(n.note || "")}</textarea>
    ${n.by ? `<p class="mt-1 text-xs text-muted">Terakhir oleh ${esc(n.by)} · ${fDT(n.at || "")}</p>` : ""}</div>
  <div class="safe-b grid gap-2 border-t border-line px-4 pt-4"><button class="btn btn-primary h-10" data-act="save-next">Simpan &amp; berikutnya</button><div class="grid grid-cols-2 gap-2"><button class="btn h-10" data-act="save">Simpan</button>${isLead(S.me) && r.st !== "ok" ? `<button class="btn h-10" data-act="done">${isDone(r, S.notes) ? "Buka kembali" : "Sudah dicek ›"}</button>` : ""}</div></div>`;
}

export function toastView(): string {
  const t = S.toast;
  return t ? `<div class="fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[60] mx-auto w-fit md:bottom-4 md:top-auto max-w-[90vw] rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg ${t.kind === "ok" ? "bg-ink text-bg" : "bg-st-no text-white"}" role="status">${esc(t.msg)}</div>` : "";
}

export function bottomNav(): string {
  const it = (id: "home" | "data", label: string, ic: "home" | "upload") =>
    `<a href="#/${id === "home" ? "" : "data"}" class="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${S.view === id ? "text-brand" : "text-muted"}" ${S.view === id ? 'aria-current="page"' : ""}>${icon(ic, "size-5")}${label}</a>`;
  return `<nav class="safe-nav fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface md:hidden" aria-label="Menu utama">${it("home", "Rekonsiliasi", "home")}${it("data", "Data", "upload")}</nav>`;
}

export function skeletonView(): string {
  const b = (c: string) => `<div class="skel ${c}"></div>`;
  return `<div class="mx-auto max-w-7xl px-4 py-5" role="status" aria-label="Memuat aplikasi">${b("mb-5 h-7 w-56")}<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">${b("h-24")}${b("h-24")}${b("h-24")}${b("h-24")}</div><div class="grid gap-4 lg:grid-cols-2">${b("h-40")}${b("h-40")}</div></div>`;
}
