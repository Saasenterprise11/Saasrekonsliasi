import { describe, expect, it } from "vitest";
import { newestPhotos, photoTimeKey } from "./recent";

const P = (n: string, c: number | null, t: string) => ({ n, c, t });
const NOW = new Date("2026-12-08T05:00:00");

describe("6 data terbaru dengan format tanggal bercampur", () => {
  const data = [
    P("4033968", 160, "10/01/2026 2:38"),          // baris lama: bulan/hari = 1 Okt
    P("4042346", 39, "01/11/2026 7:58"),           // hari/bulan = 1 Nov
    P("4051550", 0, "07/12/2026 23:44"),           // gagal OCR, tanpa cap waktu di nama
    P("4051602_2026-12-08-024545", 21, "08/12/2026 2:45"),
    P("4051598_2026-12-08-024728", 650, "08/12/2026 2:47"),
    P("4051620_2026-12-08-040748", 743, "08/12/2026 4:07"),
    P("4051621_2026-12-08-040527", 237, "08/12/2026 4:05"),
    P("4051613_2026-12-08-040250", 1050, "08/12/2026 4:02"),
    P("4051612_2026-12-08-040109", 1400, "08/12/2026 4:01"),
    P("4051611_2026-12-08-035828", 1050, "08/12/2026 3:58"),
    P("4045000", 0, "12/11/2026 9:00"),            // ambigu: 12 Nov (dmy) atau 11 Des (mdy, masa depan)
  ];
  it("mengurutkan dari yang terbaru", () => {
    const top = newestPhotos(data, 6, NOW).map((p) => p.n.slice(0, 7));
    expect(top).toEqual(["4051620", "4051621", "4051613", "4051612", "4051611", "4051598"]);
  });
  it("tanpa cap waktu di nama: memilih tafsir yang tidak di masa depan dan terdekat", () => {
    expect(photoTimeKey(data[0], NOW)).toBe(20261001 * 1_000_000 + 23800);   // 1 Okt 2026
    expect(photoTimeKey(data[1], NOW)).toBe(20261101 * 1_000_000 + 75800);   // 1 Nov 2026
    expect(photoTimeKey(data[2], NOW)).toBe(20261207 * 1_000_000 + 234400);  // 7 Des 2026
    expect(photoTimeKey(data[10], NOW)).toBe(20261112 * 1_000_000 + 90000);  // 12 Nov 2026
  });
});

import { uniquePhotoCount } from "./recent";
describe("total foto = nomor voucher unik", () => {
  it("foto ganda dengan angka depan sama dihitung satu", () => {
    const photos = [
      P("2220001_2026-12-08-010101", 10, "08/12/2026 1:01"),
      P("2220001_2026-12-08-010150", 10, "08/12/2026 1:01"),   // foto kedua voucher yang sama
      P("4051550", 0, "07/12/2026 23:44"),
      P("4051550(1)", 0, "07/12/2026 23:45"),
      P("4051550_2026-12-07-234500", 60, "07/12/2026 23:45"),
      P("4051602", 21, "08/12/2026 2:45"),
      P("abc", 5, "08/12/2026 3:00"),                          // tanpa 7 angka: tidak dihitung
    ];
    expect(uniquePhotoCount(photos)).toBe(3);
  });
});

import { formatTimeKey, normalizePhotoTimes } from "./recent";
import { tsEngine } from "./engine/ts-engine";
describe("waktu foto disamakan ke hari/bulan (seperti Clearing)", () => {
  const NOW2 = new Date("2026-12-09T05:00:00");
  it("formatTimeKey", () => {
    expect(formatTimeKey(20261208024545)).toBe("08/12/2026 02:45:45");
  });
  it("baris campur format: pilih foto terbaru yang benar untuk voucher bernomor sama", () => {
    const photos = normalizePhotoTimes([
      P("4051550", 0, "07/12/2026 23:44"),                              // gagal OCR, hari/bulan
      P("4051550_2026-12-08-010000", 60, "08/12/2026 1:00"),             // ulang, lebih baru
      P("4033968", 160, "10/01/2026 2:38"),                              // baris lama bulan/hari = 1 Okt
    ], NOW2);
    expect(photos[0].t).toBe("07/12/2026 23:44:00");
    expect(photos[1].t).toBe("08/12/2026 01:00:00");
    expect(photos[2].t).toBe("01/10/2026 02:38:00");
    const r = tsEngine.reconcile({ vouchers: [{ k: "4051550", qty: 60 }] as any, photos, mode: "newest", date_order: "dmy" } as any);
    expect(r.rows[0].cnt).toBe(60);
    expect(r.rows[0].st).toBe("ok");
    expect(r.issues.some((i) => /tidak konsisten/i.test(i.t))).toBe(false);
  });
});
