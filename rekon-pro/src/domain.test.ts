import { describe, expect, it } from "vitest";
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
