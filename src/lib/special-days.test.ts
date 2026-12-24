import { describe, expect, it } from "vitest";
import { nextOccurrence, specialDaySchema, upcoming } from "./special-days";

describe("special days", () => {
  it("finds this year's date if still ahead, else next year's", () => {
    expect(nextOccurrence(12, 25, "2026-12-23")).toBe("2026-12-25");
    expect(nextOccurrence(12, 23, "2026-12-23")).toBe("2026-12-23");
    expect(nextOccurrence(1, 5, "2026-12-23")).toBe("2027-01-05");
  });
  it("moves Feb 29 to Feb 28 in common years only", () => {
    expect(nextOccurrence(2, 29, "2027-01-10")).toBe("2027-02-28");
    expect(nextOccurrence(2, 29, "2027-03-01")).toBe("2028-02-29");
  });
  it("counts days and the age being turned", () => {
    expect(upcoming({ month: 12, day: 25, year: 2000 }, "2026-12-23")).toEqual({ date: "2026-12-25", inDays: 2, turns: 26 });
    expect(upcoming({ month: 12, day: 25, year: null }, "2026-12-23").turns).toBeNull();
  });
  it("rejects impossible dates", () => {
    const base = { kind: "birthday", name: "A", year: null };
    expect(specialDaySchema.safeParse({ ...base, month: 4, day: 31 }).success).toBe(false);
    expect(specialDaySchema.safeParse({ ...base, month: 2, day: 29 }).success).toBe(true);
  });
});
