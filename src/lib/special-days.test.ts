import { describe, expect, it } from "vitest";
import { checkSpecialDay, fromDateBox, nextOccurrence, specialDaySchema, toDateBox, upcoming } from "./special-days";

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
  it("takes 29 February with a leap year or no year, and refuses it in any other", () => {
    const leap = { kind: "birthday", name: "A", month: 2, day: 29 };
    expect(checkSpecialDay({ ...leap, year: 2000 }, "2026-12-23")).toHaveProperty("data");
    expect(checkSpecialDay({ ...leap, year: null }, "2026-12-23")).toHaveProperty("data");
    expect(checkSpecialDay({ ...leap, year: 2001 }, "2026-12-23")).toEqual({ error: "That year doesn't have that day" });
  });
  it("refuses a birthday still to come, in words, but not an anniversary", () => {
    const day = { name: "A", month: 12, day: 24, year: 2026 };
    expect(checkSpecialDay({ ...day, kind: "birthday" }, "2026-12-23")).toEqual({ error: "That birthday is still to come. Check the year." });
    expect(checkSpecialDay({ ...day, kind: "birthday" }, "2026-12-24")).toHaveProperty("data");
    expect(checkSpecialDay({ ...day, kind: "birthday", year: null }, "2026-12-23")).toHaveProperty("data");
    expect(checkSpecialDay({ ...day, kind: "anniversary" }, "2026-12-23")).toHaveProperty("data");
    expect(upcoming({ month: 6, day: 1, year: 2028 }, "2026-12-23").turns).toBeNull();
  });
  it("goes to the date box and back without changing", () => {
    for (const saved of [{ month: 2, day: 29, year: 2004 }, { month: 2, day: 29, year: null }, { month: 12, day: 31, year: null }, { month: 7, day: 4, year: 1990 }]) {
      expect(fromDateBox(toDateBox(saved, "2026-12-23"), saved.year !== null)).toEqual(saved);
    }
    expect(toDateBox({ month: 2, day: 29, year: null }, "2026-12-23")).toBe("2024-02-29");
    expect(toDateBox({ month: 2, day: 29, year: 2001 }, "2026-12-23")).toBe("");
  });
});
