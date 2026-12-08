import { describe, expect, it } from "vitest";
import { tsEngine } from "./ts-engine";
import type { Photo, Voucher } from "./types";

/** Anggaran kecepatan: data satu bulan operasi (≈ 50.000 voucher, 55.000 foto termasuk ganda) harus terhitung ≪ 1 detik. */
describe("kinerja", () => {
  const N = 50_000;
  const vouchers: Voucher[] = Array.from({ length: N }, (_, i) => ({ k: String(4_000_000 + i), tgl: "2026-12-07", sh: String((i % 3) + 1), gr: "ABCD"[i % 4], item: "PIPA " + (i % 40), mc: "MC-1", lo: "L" + i, pic: "WL" + (i % 90), qty: 100 + (i % 900) }));
  const photos: Photo[] = [];
  for (let i = 0; i < N; i++) {
    if (i % 17 === 0) continue;
    photos.push({ n: String(4_000_000 + i), c: i % 23 === 0 ? 99 : 100 + (i % 900), t: `2026-12-07 ${String(8 + (i % 12)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}:00` });
    if (i % 9 === 0) photos.push({ n: `${4_000_000 + i}(1)`, c: 100 + (i % 900), t: "2026-12-07 23:00:00" });
  }
  it(`rekonsiliasi ${N.toLocaleString("id-ID")} voucher + ${photos.length.toLocaleString("id-ID")} foto`, () => {
    tsEngine.reconcile({ vouchers, photos, mode: "last" }); // pemanasan JIT
    const t0 = performance.now();
    const out = tsEngine.reconcile({ vouchers, photos, mode: "last" });
    const ms = performance.now() - t0;
    console.log(`PERF reconcile: ${ms.toFixed(0)} ms, baris ${out.rows.length}`);
    expect(out.rows.length).toBe(N);
    expect(ms).toBeLessThan(1500); // batas longgar agar tidak rapuh di mesin lambat; nilai nyata jauh di bawahnya
  });
});
