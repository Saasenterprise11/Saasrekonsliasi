/** Tipe bersama untuk mesin rekonsiliasi (Rust/WASM dan TypeScript cadangan). */

export type Status = "ok" | "no" | "cl" | "wl" | "ocr" | "or";
/** newest: foto terbaru menang (disarankan); last: terakhir yang count-nya terbaca (v4); max: count terbesar. */
export type DateOrderOpt = "auto" | "mdy" | "dmy";
export type DupMode = "newest" | "last" | "max";

export interface RawVoucher {
  no: unknown;
  tgl: string;
  sh: string;
  gr: string;
  item: string;
  mc: string;
  lo: string;
  pic: string;
  qty: unknown;
}

export interface Voucher {
  k: string;
  tgl: string;
  sh: string;
  gr: string;
  item: string;
  mc: string;
  lo: string;
  pic: string;
  qty: number;
  /** Status Voucher dari WMS ("Close", "Selesai Timbang", …). Diisi oleh impor; tidak dipakai mesin hitung. */
  vs?: string;
}

export interface RawPhoto {
  n: unknown;
  c: unknown;
  t: unknown;
}

export interface Photo {
  n: string;
  c: number | null;
  t: string;
}

export interface PreparedVouchers {
  vouchers: Voucher[];
  skipped: number;
}

export interface PreparedPhotos {
  photos: Photo[];
  no_count: number;
}

export interface ReconInput {
  vouchers: Voucher[];
  photos: Photo[];
  mode: DupMode;
  /** Urutan tanggal bergaris miring pada waktu foto. Default "auto": disimpulkan dari data. */
  date_order?: DateOrderOpt;
}

/** Satu baris hasil rekonsiliasi. `qty` null = foto tanpa voucher. */
export interface Row {
  no: string;
  tgl: string;
  sh: string;
  gr: string;
  item: string;
  mc: string;
  lo: string;
  pic: string;
  qty: number | null;
  n: number;
  cnt: number | null;
  ft: string;
  fn: string;
  dup: string;
  d: number | null;
  st: Status;
  /** Penyesuaian gaya Clearing (satuan, salah ketik); diisi lapisan aplikasi, bukan mesin. */
  ca?: import("../clearing").RowAdj;
}

export type Level = "err" | "warn" | "info" | "ok";

export interface Issue {
  lv: Level;
  t: string;
  d: string;
  fx: string;
}

export interface ReconOutput {
  rows: Row[];
  bad: string[];
  out_of_range: number;
  issues: Issue[];
}

export interface Engine {
  /** Nama mesin yang aktif, ditampilkan di UI. */
  readonly kind: "rust-wasm" | "typescript";
  readonly version: string;
  prepareVouchers(raw: RawVoucher[]): PreparedVouchers;
  preparePhotos(raw: RawPhoto[]): PreparedPhotos;
  reconcile(input: ReconInput): ReconOutput;
}
