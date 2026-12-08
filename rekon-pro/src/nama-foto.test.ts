import { describe, expect, it } from "vitest";
import { vkey } from "./engine/ts-engine";

/** Nama foto di Sheet rekap: hanya dibaca bila diawali angka (7 angka pertama = no voucher). */
describe("nama foto → no voucher", () => {
  it.each([
    ["4033843", "4033843"],
    ["4033843 _", "4033843"],
    ["4033843_", "4033843"],
    ["4033843(1)", "4033843"],
    ["4033843_2026-12-04-100500", "4033843"],
    ["4033843.jpg", "4033843"],
    [" 4033843", "4033843"],
  ])("%j dibaca sebagai %s", (nama, hasil) => expect(vkey(nama)).toBe(hasil));

  it.each(["IMG 4033843", "_4033843", "foto-4033843", "(4033843)", "403384", ""])(
    "%j tidak dibaca (tidak diawali 7 angka)",
    (nama) => expect(vkey(nama)).toBeNull(),
  );
});
