import { describe, expect, it } from "vitest";
import { dayStreak, weeklyCounts } from "./day-streak";

describe("dayStreak", () => {
  it("counts a run ending today or yesterday, and breaks after two empty days", () => {
    expect(dayStreak(["2026-12-15", "2026-12-16", "2026-12-17"], "2026-12-17")).toEqual({ current: 3, best: 3, total: 3 });
    expect(dayStreak(["2026-12-15", "2026-12-16"], "2026-12-17").current).toBe(2);
    expect(dayStreak(["2026-12-14", "2026-12-15"], "2026-12-17").current).toBe(0);
  });
  it("dedupes same-day sessions, ignores the future, keeps the best run", () => {
    const r = dayStreak(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-10", "2026-12-10", "2027-01-01"], "2026-12-10");
    expect(r).toEqual({ current: 1, best: 3, total: 4 });
    expect(dayStreak([], "2026-12-10")).toEqual({ current: 0, best: 0, total: 0 });
  });
  it("buckets by week", () => {
    expect(weeklyCounts(["2026-12-07", "2026-12-13", "2026-12-14"], ["2026-12-07", "2026-12-14"])).toEqual([2, 1]);
  });
});
