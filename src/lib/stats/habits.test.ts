import { describe, expect, it } from "vitest";
import { aggregateHabitCompletion, longestActiveStreak } from "./habits";

describe("aggregateHabitCompletion", () => {
  it("weights by summed counts, not the average of per-habit rates", () => {
    // A long-running habit at a low rate, plus one just started at a perfect
    // rate. The naive average of rates would be (10% + 100%) / 2 = 55%; the
    // correct weighted rate is (9 + 1) / (90 + 1) ≈ 11%.
    const rate = aggregateHabitCompletion([
      { scheduledCount: 90, completedCount: 9 },
      { scheduledCount: 1, completedCount: 1 },
    ]);
    expect(rate.scheduledCount).toBe(91);
    expect(rate.completedCount).toBe(10);
    expect(rate.rate).toBeCloseTo(10 / 91);
  });

  it("zero habits, or all-zero-scheduled, is a 0 rate — not NaN", () => {
    expect(aggregateHabitCompletion([]).rate).toBe(0);
    expect(
      aggregateHabitCompletion([{ scheduledCount: 0, completedCount: 0 }]).rate,
    ).toBe(0);
  });
});

describe("longestActiveStreak", () => {
  it("is the max current streak across habits", () => {
    expect(
      longestActiveStreak([
        { currentStreak: 3 },
        { currentStreak: 12 },
        { currentStreak: 7 },
      ]),
    ).toBe(12);
  });

  it("is 0 with no habits", () => {
    expect(longestActiveStreak([])).toBe(0);
  });
});
