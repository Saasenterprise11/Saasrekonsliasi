import { describe, expect, it, vi } from "vitest";
import { todayISO, visibleToMe } from "./domain";
import type { Row } from "./engine/types";

const row = (tgl: string, gr: string) => ({ tgl, gr }) as unknown as Row;
const shift = { role: "shift", group: "A", name: "" } as never;
const spv = { role: "spv", group: "A", name: "" } as never;

describe("peran shift: hanya shift hari ini", () => {
  const today = "2026-12-07";
  it("melihat grup sendiri pada hari ini", () => expect(visibleToMe(row(today, "A"), shift, today)).toBe(true));
  it("tidak melihat hari sebelumnya", () => expect(visibleToMe(row("2026-12-06", "A"), shift, today)).toBe(false));
  it("tidak melihat grup lain", () => expect(visibleToMe(row(today, "B"), shift, today)).toBe(false));
  it("hari berganti: data kemarin hilang", () => expect(visibleToMe(row(today, "A"), shift, "2026-12-08")).toBe(false));
  it("supervisor tetap melihat semua", () => expect(visibleToMe(row("2026-12-01", "B"), spv, today)).toBe(true));
  it("todayISO memakai tanggal lokal", () => expect(todayISO(new Date(2026, 11, 7, 23, 59))).toBe("2026-12-07"));
});

import { canImport, currentShift, qadLocked, qadRecap, shiftDay, shiftWindow } from "./domain";
describe("shift berjalan", () => {
  const at = (h: number, m = 0, day = 7) => new Date(2026, 11, day, h, m);
  it("pagi 07.00-14.59 = shift 1", () => { expect(currentShift(at(7)).sh).toBe("1"); expect(currentShift(at(14, 59)).sh).toBe("1"); });
  it("15.00-22.59 = shift 2", () => { expect(currentShift(at(15)).sh).toBe("2"); expect(currentShift(at(22, 59)).sh).toBe("2"); });
  it("23.00-06.59 = shift 3", () => { expect(currentShift(at(23)).sh).toBe("3"); expect(currentShift(at(3)).sh).toBe("3"); });
  it("dini hari masih hari kerja kemarin", () => { expect(currentShift(at(3)).tgl).toBe("2026-12-06"); expect(shiftDay(at(6, 59))).toBe("2026-12-06"); expect(shiftDay(at(7))).toBe("2026-12-07"); });
  it("jam shift ditampilkan", () => { expect(shiftWindow("1")).toBe("07.00–15.00"); expect(shiftWindow("3")).toBe("23.00–07.00"); });
});
describe("rekap QAD per shift", () => {
  const r = (tgl: string, sh: string, gr: string, qty: number) => ({ tgl, sh, gr, qty, cnt: qty, st: "ok" }) as unknown as Row;
  const rows = [r("2026-12-06", "1", "A", 10), r("2026-12-07", "1", "A", 5), r("2026-12-07", "1", "B", 7)];
  const f = { dt: "all" } as never; const shiftA = { role: "shift", group: "A", name: "" } as never;
  it("shift: hanya hari kerja ini bila anyDay=false", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 7, 10, 0));
    expect(qadRecap(rows, shiftA, f, {}, false).map((x) => x.key)).toEqual(["2026-12-07|1"]);
    vi.setSystemTime(new Date(2026, 11, 9, 10, 0));
    expect(qadRecap(rows, shiftA, f, {}, false).map((x) => x.key)).toEqual([]);
    vi.useRealTimers();
  });
  it("shift: seluruh riwayat grupnya bila anyDay=true", () => expect(qadRecap(rows, shiftA, f, {}, true).map((x) => x.key)).toEqual(["2026-12-06|1", "2026-12-07|1"]));
  it("status Belum diisi → OK bila QAD sama", () => {
    expect(qadRecap(rows, shiftA, f, {}, true)[0].status).toBe("Belum diisi");
    expect(qadRecap(rows, shiftA, f, { "2026-12-06|1": "10" }, true)[0].status).toBe("OK");
    expect(qadRecap(rows, shiftA, f, { "2026-12-06|1": "9" }, true)[0].status).toBe("Selisih");
  });
});

describe("kunci QAD shift lampau", () => {
  const now = new Date(2026, 11, 7, 10, 0); // shift 1, 7 Des
  const shiftA = { role: "shift", group: "A", name: "" } as never; const spv = { role: "spv", group: "A", name: "" } as never;
  it("shift berjalan boleh diisi/diubah", () => expect(qadLocked("2026-12-07|1", true, shiftA, now)).toBe(false));
  it("shift lampau yang LUPA diisi boleh diisi", () => expect(qadLocked("2026-12-06|3", false, shiftA, now)).toBe(false));
  it("shift lampau yang sudah terisi terkunci", () => expect(qadLocked("2026-12-06|3", true, shiftA, now)).toBe(true));
  it("supervisor tidak terkunci", () => expect(qadLocked("2026-12-06|3", true, spv, now)).toBe(false));
});

describe("hak impor", () => {
  it.each(["shift", "spv", "admin"])("peran %s boleh impor", (role) => expect(canImport({ role, group: "A", name: "" } as never)).toBe(true));
});
