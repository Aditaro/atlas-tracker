import { describe, expect, it } from "vitest";
import { moodSplit, periodFor, tally } from "./overview";

describe("overview", () => {
  it("builds week and month periods with neighbours", () => {
    expect(periodFor("week", "2026-12-17")).toMatchObject({ from: "2026-12-14", to: "2026-12-20", prev: "2026-12-10", next: "2026-12-24" });
    expect(periodFor("month", "2026-12-17")).toMatchObject({ from: "2026-12-01", to: "2026-12-31", prev: "2026-11-01", next: "2027-01-01" });
  });
  it("compares mood with and without an activity, only with enough days", () => {
    const mood = new Map([["d1", 5], ["d2", 4], ["d3", 5], ["d4", 2], ["d5", 3], ["d6", 2]]);
    expect(moodSplit(mood, new Set(["d1", "d2", "d3"]))).toEqual({ withAvg: 4.7, withoutAvg: 2.3, withDays: 3, withoutDays: 3 });
    expect(moodSplit(mood, new Set(["d1", "d2"]))).toBeNull();
    expect(moodSplit(new Map(), new Set())).toBeNull();
  });
  it("tallies case-insensitively and ignores blanks", () => {
    expect(tally(["Stress", "stress", null, " ", "Boredom"])).toEqual([{ key: "stress", count: 2 }, { key: "boredom", count: 1 }]);
  });
});
