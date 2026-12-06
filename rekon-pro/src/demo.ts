/** Data contoh deterministik (porting dari demoData() aplikasi lama). */
import type { Photo, Voucher } from "./engine/types";

export function demoData(): { v: Voucher[]; f: Photo[] } {
  let s = 20261206;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const ITEMS = [
    "PIPA RUCIKA STANDARD AW 1/2 X 4M", "PIPA RUCIKA STANDARD AW 3/4 X 4M", "PIPA RUCIKA STANDARD AW 1 X 4M",
    "PIPA RUCIKA STANDARD AW 1.1/4 X 4M", "PIPA RUCIKA STANDARD AW 2 X 4M", "PIPA RUCIKA STANDARD AW 3 X 4M",
    "PIPA RUCIKA STANDARD D 4 X 4M", "PIPA RUCIKA STANDARD D 5 X 4M",
  ];
  const QB = [600, 480, 360, 240, 180, 120, 60, 45];
  const SH = ["1", "2", "3"];
  const SH_H: Record<string, number> = { "1": 7, "2": 15, "3": 23 };
  const p2 = (n: number) => String(n).padStart(2, "0");
  const base = new Date(2026, 11, 3);
  const V: Voucher[] = [];
  const F: Photo[] = [];
  let no = 4033000;

  for (let d = 0; d < 4; d++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + d);
    const iso = `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
    SH.forEach((sh, si) => {
      const gr = "ABCD"[(d + si) % 4];
      const n = ri(87, 100);
      for (let i = 0; i < n; i++) {
        no += rnd() < 0.06 ? ri(2, 3) : 1;
        const ii = ri(0, ITEMS.length - 1);
        const qty = QB[ii] * ri(1, 3) + (rnd() < 0.3 ? ri(1, 4) * 10 : 0);
        const mc = "MC-" + ri(1, 6);
        const lo = "LR-" + ri(100, 999);
        const hh = (SH_H[sh] + Math.floor(i / 12)) % 24;
        const mm = ri(0, 59);
        const dd = new Date(dt);
        if (SH_H[sh] + Math.floor(i / 12) >= 24) dd.setDate(dd.getDate() + 1);
        // bulan/hari/tahun jam:menit — sama dengan format yang dibaca mesin
        const tf = `${p2(dd.getMonth() + 1)}/${p2(dd.getDate())}/${dd.getFullYear()} ${p2(hh)}:${p2(mm)}`;
        V.push({ k: String(no), tgl: iso, sh, gr, item: ITEMS[ii], mc, lo, qty, pic: "WL00" + ri(10, 40) });

        const r = rnd();
        let cnt: number | null = null;
        let photo = true;
        if (r < 0.07) photo = false;
        else if (r < 0.1) cnt = null;
        else if (r < 0.17) cnt = qty + ri(1, 3) * 10;
        else if (r < 0.25) cnt = qty - ri(1, 4) * 5;
        else cnt = qty;
        if (!photo) continue;
        if (r >= 0.07 && r < 0.1) {
          F.push({ n: String(no), c: null, t: tf });
        } else {
          if (rnd() < 0.08) F.push({ n: `${no}(1)`, c: (cnt as number) - ri(1, 2) * 10, t: tf.slice(0, -2) + p2(Math.max(0, mm - 5)) });
          F.push({ n: String(no), c: cnt, t: tf });
        }
      }
    });
  }
  // foto tanpa voucher: nomor yang dilewati di dalam rentang
  const have = new Set(V.map((v) => +v.k));
  let o = 0;
  for (let k = 4033005; k < no && o < 5; k++) {
    if (!have.has(k) && rnd() < 0.6) {
      F.push({ n: String(k), c: ri(1, 6) * 60, t: "12/05/2026 10:" + p2(ri(0, 59)) });
      o++;
    }
  }
  return { v: V, f: F };
}
