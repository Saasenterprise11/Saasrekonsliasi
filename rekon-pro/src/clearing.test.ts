import { describe, expect, it } from "vitest";
import { applyClearing, convFactor, emptyCl, nearV, voucherNoTolerant } from "./clearing";
import type { Row } from "./engine/types";

const R = (o: Partial<Row>): Row => ({ no: "0000000", tgl: "", sh: "", gr: "", item: "", mc: "", lo: "", pic: "", qty: 0, n: 1, cnt: 0, ft: "", fn: "", dup: "", d: 0, st: "ok", ...o });
const mk = (no: string, qty: number, cnt: number | null, item = "A"): Row => {
  const d = cnt == null ? null : cnt - qty;
  return R({ no, qty, cnt, d, item, st: cnt == null ? "ocr" : d! > 0 ? "cl" : d! < 0 ? "wl" : "ok" });
};

describe("voucherNoTolerant", () => {
  it("membaca nomor yang tidak rapi", () => {
    expect(voucherNoTolerant("No. 4051602")).toBe("4051602");
    expect(voucherNoTolerant("'4051602")).toBe("4051602");
    expect(voucherNoTolerant("4051602-01")).toBe("4051602");
    expect(voucherNoTolerant("4051602, 4051603")).toBe("4051602");
    expect(voucherNoTolerant("12-1000009")).toBe("1000009");
    expect(voucherNoTolerant("123456")).toBeNull();
  });
});

describe("nearV & convFactor", () => {
  it("nearV: satu angka beda atau dua angka tertukar", () => {
    expect(nearV("4051602", "4051603")).toBe(true);
    expect(nearV("4051602", "4051620")).toBe(true);
    expect(nearV("4051602", "4051702")).toBe(true);
    expect(nearV("4051602", "4051632")).toBe(true);
    expect(nearV("4051602", "4051699")).toBe(false);
    expect(nearV("4051602", "4051602")).toBe(false);
  });
  it("convFactor", () => {
    expect(convFactor(1200, 48)).toBe(25);
    expect(convFactor(48, 1200)).toBeCloseTo(1 / 25);
    expect(convFactor(100, 99)).toBeNull();
    expect(convFactor(100, 100)).toBeNull();
  });
});

describe("applyClearing: satuan", () => {
  it("saran saja bila belum divalidasi", () => {
    const r = applyClearing([mk("4000001", 1200, 48)], emptyCl()).rows[0];
    expect(r.st).toBe("wl");
    expect(r.ca?.sat?.f).toBe(25);
  });
  it("validasi per voucher mengubah jadi Sesuai", () => {
    const st = emptyCl(); st.conv["v:4000001"] = { f: 25, by: "spv", at: "" };
    const r = applyClearing([mk("4000001", 1200, 48)], st).rows[0];
    expect(r.st).toBe("ok"); expect(r.d).toBe(0); expect(r.ca?.conv?.scope).toBe("v"); expect(r.ca?.conv?.was.st).toBe("wl");
  });
  it("validasi per item berlaku untuk voucher item yang sama, tidak untuk item lain", () => {
    const st = emptyCl(); st.conv["i:a"] = { f: 25, by: "spv", at: "" };
    const out = applyClearing([mk("4000001", 1200, 48, "A"), mk("4000002", 600, 24, "A"), mk("4000003", 600, 24, "B")], st).rows;
    expect(out[0].st).toBe("ok"); expect(out[1].st).toBe("ok"); expect(out[2].st).toBe("wl");
  });
  it("otomatis bila >= 2 voucher satu item berpola sama dan tidak ada yang lain", () => {
    const out = applyClearing([mk("4000001", 1200, 48), mk("4000002", 600, 24)], emptyCl()).rows;
    expect(out.every((r) => r.st === "ok" && r.ca?.conv?.scope === "auto")).toBe(true);
  });
  it("tidak otomatis bila ada voucher item itu yang sudah pas", () => {
    const out = applyClearing([mk("4000001", 1200, 48), mk("4000002", 600, 24), mk("4000003", 50, 50)], emptyCl()).rows;
    expect(out[0].st).toBe("wl"); expect(out[0].ca?.sat).toBeTruthy();
  });
  it("penolakan otomatis ('c:item') menahan penerapan otomatis", () => {
    const st = emptyCl(); st.rej["c:a"] = 1;
    const out = applyClearing([mk("4000001", 1200, 48), mk("4000002", 600, 24)], st).rows;
    expect(out.every((r) => r.st === "wl")).toBe(true);
  });
  it("validasi basi (qty tidak lagi = count x f) tidak diterapkan", () => {
    const st = emptyCl(); st.conv["v:4000001"] = { f: 25, by: "spv", at: "" };
    expect(applyClearing([mk("4000001", 1300, 48)], st).rows[0].st).toBe("wl");
  });
});

describe("applyClearing: salah ketik", () => {
  const rows = () => [mk("4000001", 60, null), R({ no: "4000010", st: "or", qty: null, cnt: 60, n: 1, ft: "08/12/2026 02:45:00", fn: "4000010_x", dup: "", d: null, item: "" }), mk("4000002", 10, 10)];
  it("saran dengan keyakinan 'qty sama'", () => {
    const out = applyClearing(rows().map((r) => (r.no === "4000001" ? R({ no: "4000001", qty: 60, cnt: null, d: null, st: "no", n: 0 }) : r)), emptyCl()).rows;
    const v = out.find((r) => r.no === "4000001")!;
    expect(v.st).toBe("no"); expect(v.ca?.mr).toEqual({ k: "4000010", rank: "qty sama", cnt: 60 });
  });
  it("validasi memindahkan foto ke voucher dan menghapus baris 'foto tanpa voucher'", () => {
    const st = emptyCl(); st.fix["4000001"] = { to: "4000010", by: "spv", at: "" };
    const input = rows().map((r) => (r.no === "4000001" ? R({ no: "4000001", qty: 60, cnt: null, d: null, st: "no", n: 0 }) : r));
    const res = applyClearing(input, st);
    const v = res.rows.find((r) => r.no === "4000001")!;
    expect(v.st).toBe("ok"); expect(v.cnt).toBe(60); expect(v.ca?.fx?.to).toBe("4000010");
    expect(res.rows.some((r) => r.no === "4000010")).toBe(false);
    expect(res.fixed).toBe(1);
  });
  it("saran ditolak tidak muncul lagi", () => {
    const st = emptyCl(); st.rej["t:4000001"] = 1;
    const input = rows().map((r) => (r.no === "4000001" ? R({ no: "4000001", qty: 60, cnt: null, d: null, st: "no", n: 0 }) : r));
    expect(applyClearing(input, st).rows.find((r) => r.no === "4000001")!.ca?.mr).toBeUndefined();
  });
});

import { ingestVouchers } from "./ingest";
import { tsEngine } from "./engine/ts-engine";
describe("impor voucher dengan nomor tidak rapi", () => {
  it("nomor 'No. 4051602' dan '4051603-01' tetap terbaca, nomor tanpa 7 angka dilewati", () => {
    const res = ingestVouchers([
      { "No Voucher": "No. 4051602", Qty: "10", "Nama Item": "A" },
      { "No Voucher": "4051603-01", Qty: "20", "Nama Item": "A" },
      { "No Voucher": "4051604", Qty: "30", "Nama Item": "A" },
      { "No Voucher": "abc", Qty: "5", "Nama Item": "A" },
    ] as any, tsEngine as any);
    expect(res.ok).toBe(true);
    expect(res.vouchers.map((v) => v.k).sort()).toEqual(["4051602", "4051603", "4051604"]);
  });
});

import { pendingAction } from "./clearing";
describe("pilih dulu, lalu Simpan (pendingAction)", () => {
  const sat = (extra: Partial<Row> = {}) => R({ no: "4000001", qty: 1200, cnt: 48, d: -1152, st: "wl", item: "A", ca: { sat: { f: 25, n: 1 } }, ...extra });
  const mr = R({ no: "4000002", qty: 60, cnt: null, d: null, st: "no", n: 0, ca: { mr: { k: "4000010", rank: "qty sama", cnt: 60 } } });
  it("tanpa pilihan: tidak ada yang disimpan", () => {
    expect(pendingAction(sat(), undefined)).toBeNull();
    expect(pendingAction(sat(), {})).toBeNull();
    expect(pendingAction(undefined, { conv: "v" })).toBeNull();
  });
  it("satuan: per voucher atau per item", () => {
    expect(pendingAction(sat(), { conv: "v" })).toEqual({ kind: "conv", scope: "v", f: 25 });
    expect(pendingAction(sat(), { conv: "i" })).toEqual({ kind: "conv", scope: "i", f: 25 });
  });
  it("per item tanpa nama item jatuh ke per voucher", () => {
    expect(pendingAction(sat({ item: "" }), { conv: "i" })).toEqual({ kind: "conv", scope: "v", f: 25 });
  });
  it("salah ketik: benar atau bukan", () => {
    expect(pendingAction(mr, { fix: "ok" })).toEqual({ kind: "fix-ok", to: "4000010" });
    expect(pendingAction(mr, { fix: "no" })).toEqual({ kind: "fix-no" });
  });
  it("pilihan basi (saran sudah hilang) diabaikan", () => {
    expect(pendingAction(R({ no: "4000003", st: "ok" }), { conv: "v", fix: "ok" })).toBeNull();
  });
});
