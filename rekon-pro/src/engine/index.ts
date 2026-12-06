/**
 * Pemuat mesin. Bila `core/pkg` (hasil `npm run build:wasm`) ada, pakai mesin
 * Rust/WebAssembly; bila tidak ada atau gagal dimuat, pakai mesin TypeScript.
 */
import type { Engine, PreparedPhotos, PreparedVouchers, RawPhoto, RawVoucher, ReconInput, ReconOutput } from "./types";
import { tsEngine } from "./ts-engine";

interface WasmModule {
  default: (input?: unknown) => Promise<unknown>;
  core_version: () => string;
  prepare_vouchers: (json: string) => string;
  prepare_photos: (json: string) => string;
  reconcile: (json: string) => string;
}

// import.meta.glob mengembalikan objek kosong bila file belum ada, sehingga build
// tetap berjalan tanpa WASM.
const wasmModules = import.meta.glob<WasmModule>("../../core/pkg/rekon_core.js");

function call<T>(fn: (s: string) => string, payload: unknown): T {
  const out = JSON.parse(fn(JSON.stringify(payload))) as T & { error?: string };
  if (out && typeof out === "object" && "error" in out && out.error) throw new Error(out.error);
  return out;
}

export function wasmEngine(m: WasmModule): Engine {
  return {
    kind: "rust-wasm",
    version: m.core_version(),
    prepareVouchers: (raw: RawVoucher[]) => call<PreparedVouchers>(m.prepare_vouchers, raw),
    preparePhotos: (raw: RawPhoto[]) => call<PreparedPhotos>(m.prepare_photos, raw),
    reconcile: (input: ReconInput) => call<ReconOutput>(m.reconcile, input),
  };
}

export async function loadEngine(): Promise<Engine> {
  const loader = Object.values(wasmModules)[0];
  if (loader) {
    try {
      const m = await loader();
      await m.default();
      return wasmEngine(m);
    } catch (e) {
      console.warn("Modul WASM gagal dimuat, memakai mesin TypeScript.", e);
    }
  }
  return tsEngine;
}

export type { Engine } from "./types";
