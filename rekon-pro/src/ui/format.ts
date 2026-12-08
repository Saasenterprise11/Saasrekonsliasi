/** Pemformat tampilan. */

export const esc = (s: unknown): string =>
  String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export const fmt = (n: number) => Number(n).toLocaleString("id-ID");
export const sgn = (d: number) => (d > 0 ? "+" : d < 0 ? "−" : "") + fmt(Math.abs(d));
export const pctS = (n: number) => n.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";

/** Kelas warna untuk selisih: hijau (0), biru (lebih), merah (kurang). */
export const dcls = (d: number) => (d === 0 ? "text-muted" : d > 0 ? "text-st-cl" : "text-st-no");

const D1 = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" });
const D2 = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** "2026-12-06" → "06 Des 2026" (tanpa pergeseran zona waktu). */
export function fD(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? D1.format(new Date(+m[1], +m[2] - 1, +m[3])) : iso || "–";
}
export const fDT = (iso: string) => (iso ? D2.format(new Date(iso)) : "–");

export const shortItem = (n: string) => String(n).replace(/^PIPA\s+RUCIKA\s+STANDARD\s+/i, "").replace(/\s+/g, " ");

const P = {
  dl: "M12 3v12m0 0 4-4m-4 4-4-4M5 21h14",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
  search: "m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z",
  x: "M18 6 6 18M6 6l12 12",
  check: "M20 6 9 17l-5-5",
  alert: "M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  info: "M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z",
  trash: "M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6",
  copy: "M9 9h10v12H9zM5 15V3h10",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  db: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  table: "M3 5h18v14H3zM3 10h18M9 5v14",
  menu: "M4 6h16M4 12h16M4 18h16",
  sync: "M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18 2v4h-4M6 22v-4h4",
  chip: "M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM10 10h4v4h-4z",
} as const;
export type IconName = keyof typeof P;

/** Ukuran default size-4 bila kelas tidak menyebut ukuran, agar SVG tak melebar. */
export const icon = (name: IconName, cls = "") =>
  `<svg class="${/\bsize-/.test(cls) ? cls : `size-4 ${cls}`} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name]}"/></svg>`;
