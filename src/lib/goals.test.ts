import { describe, expect, it } from "vitest";

import {
  type GoalInput,
  type SourcePoint,
  computeGoalProgress,
  computeGoalProgressFromPoints,
  resolveAggregation,
  reachedOn,
} from "./goals";

const TODAY = "2024-03-15";

/** "Run 500km this year" style goal: 100-unit target over 100 days. */
const HUNDRED_DAY_GOAL: GoalInput = {
  targetValue: 100,
  direction: "increase",
  startsOn: "2024-03-01",
  dueOn: "2024-06-08", // 100 days inclusive
};

describe("resolveAggregation", () => {
  const points: SourcePoint[] = [
    { date: "2024-03-01", value: 10 },
    { date: "2024-03-05", value: 30 },
    { date: "2024-03-03", value: 20 },
  ];

  it("counts rows", () => {
    expect(resolveAggregation("count", points)).toBe(3);
    expect(resolveAggregation("count", [])).toBe(0);
  });

  it("leaves part-done habit logs out of counts and streaks but not sums", () => {
    const logs: SourcePoint[] = [
      { date: "2024-03-14", value: 500, done: false },
      { date: "2024-03-15", value: 10_000, done: true },
    ];
    expect(resolveAggregation("count", logs)).toBe(1);
    expect(resolveAggregation("sum", logs)).toBe(10_500);
    expect(resolveAggregation("streak", logs, { today: TODAY })).toBe(1);
  });

  it("sums values, defaulting a missing value to 1", () => {
    expect(resolveAggregation("sum", points)).toBe(60);
    expect(resolveAggregation("sum", [{ date: "2024-03-01" }, { date: "2024-03-02" }])).toBe(2);
    expect(resolveAggregation("sum", [])).toBe(0);
  });

  it("takes the latest by date, not by array order", () => {
    // The naive version returns the last element of the array (20 here).
    expect(resolveAggregation("latest", points)).toBe(30);
    expect(resolveAggregation("latest", [])).toBe(0);
  });

  it("lets a same-day correction win for latest", () => {
    const corrected: SourcePoint[] = [
      { date: "2024-03-05", value: 30 },
      { date: "2024-03-05", value: 31 },
    ];
    expect(resolveAggregation("latest", corrected)).toBe(31);
  });

  it("adds the opening balance for balance", () => {
    const transactions: SourcePoint[] = [
      { date: "2024-03-01", value: 50000 },
      { date: "2024-03-02", value: -12500 },
    ];
    expect(resolveAggregation("balance", transactions, { openingValue: 100000 })).toBe(137500);
    expect(resolveAggregation("balance", [], { openingValue: 100000 })).toBe(100000);
  });

  it("takes max and min", () => {
    expect(resolveAggregation("max", points)).toBe(30);
    expect(resolveAggregation("max_weight", points)).toBe(30);
    expect(resolveAggregation("min", points)).toBe(10);
    expect(resolveAggregation("max", [])).toBe(0);
  });

  it("does not blow the stack on a max over a huge series", () => {
    const many: SourcePoint[] = Array.from({ length: 200000 }, (_, i) => ({
      date: "2024-03-01",
      value: i,
    }));
    expect(() => resolveAggregation("max", many)).not.toThrow();
  });

  it("counts a streak up to today or yesterday", () => {
    const consecutive: SourcePoint[] = [
      { date: "2024-03-13" },
      { date: "2024-03-14" },
      { date: "2024-03-15" },
    ];
    expect(resolveAggregation("streak", consecutive, { today: TODAY })).toBe(3);
    // Ending yesterday: today isn't over, so the streak is still alive.
    expect(resolveAggregation("streak", consecutive.slice(0, 2), { today: TODAY })).toBe(2);
    // Ending the day before yesterday: broken.
    expect(resolveAggregation("streak", consecutive.slice(0, 1), { today: TODAY })).toBe(0);
    expect(resolveAggregation("streak", [], { today: TODAY })).toBe(0);
  });

  it("rejects an unknown aggregation", () => {
    expect(() => resolveAggregation("nonsense" as never, points)).toThrow(/Unknown aggregation/);
  });
});

describe("computeGoalProgress — behind schedule", () => {
  it("flags a goal whose progress lags the elapsed time", () => {
    // Day 15 of 100 (15% elapsed) but only 5% done.
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 5, { today: TODAY });
    expect(progress.pct).toBeCloseTo(0.05);
    expect(progress.elapsedPct).toBeCloseTo(0.15);
    expect(progress.onTrack).toBe(false);
    expect(progress.complete).toBe(false);
    expect(progress.remaining).toBe(95);
    expect(progress.daysRemaining).toBe(86); // 2024-03-15 .. 2024-06-08 inclusive
    expect(progress.requiredRate).toBeCloseTo(95 / 86);
  });

  it("reports a required rate above the original rate when behind", () => {
    const originalRate = 100 / 100;
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 5, { today: TODAY });
    expect(progress.requiredRate!).toBeGreaterThan(originalRate);
    expect(progress.actualRate).toBeCloseTo(5 / 15);
  });
});

describe("computeGoalProgress — ahead of schedule", () => {
  it("flags a goal running ahead of the clock", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 40, { today: TODAY });
    expect(progress.pct).toBeCloseTo(0.4);
    expect(progress.onTrack).toBe(true);
    expect(progress.requiredRate).toBeCloseTo(60 / 86);
    expect(progress.requiredRate!).toBeLessThan(1);
  });

  it("treats exactly-on-pace as on track, not behind", () => {
    // 15 of 100 days elapsed, 15 of 100 done — the boundary case a strict `>`
    // comparison gets wrong.
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 15, { today: TODAY });
    expect(progress.pct).toBeCloseTo(progress.elapsedPct!);
    expect(progress.onTrack).toBe(true);
  });

  it("is on track before the goal has started", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 0, { today: "2024-02-01" });
    expect(progress.elapsedPct).toBe(0);
    expect(progress.onTrack).toBe(true);
    expect(progress.daysElapsed).toBe(0);
    expect(progress.actualRate).toBeNull();
  });
});

describe("computeGoalProgress — already complete", () => {
  it("caps pct at 1 but keeps the overshoot visible", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 130, { today: TODAY });
    expect(progress.complete).toBe(true);
    expect(progress.pct).toBe(1);
    expect(progress.pctRaw).toBeCloseTo(1.3);
    expect(progress.remaining).toBe(0);
    expect(progress.requiredRate).toBeNull();
    expect(progress.onTrack).toBe(true);
    expect(progress.overdue).toBe(false);
  });

  it("counts an exactly-met target as complete", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 100, { today: TODAY });
    expect(progress.complete).toBe(true);
    expect(progress.pct).toBe(1);
    expect(progress.remaining).toBe(0);
  });

  it("respects an explicit achieved status even if the source lags", () => {
    const progress = computeGoalProgress(
      { ...HUNDRED_DAY_GOAL, status: "achieved" },
      3,
      { today: TODAY },
    );
    expect(progress.complete).toBe(true);
    expect(progress.onTrack).toBe(true);
    expect(progress.requiredRate).toBeNull();
  });

  it("stays complete after the deadline passes", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 100, { today: "2024-09-01" });
    expect(progress.complete).toBe(true);
    expect(progress.overdue).toBe(false);
    expect(progress.onTrack).toBe(true);
  });
});

describe("computeGoalProgress — no deadline", () => {
  it("cannot be behind without a due date", () => {
    const goal: GoalInput = { targetValue: 1800, direction: "increase", startsOn: "2024-01-01" };
    const progress = computeGoalProgress(goal, 1500, { today: TODAY });
    expect(progress.hasDeadline).toBe(false);
    expect(progress.elapsedPct).toBeNull();
    expect(progress.daysRemaining).toBeNull();
    expect(progress.requiredRate).toBeNull();
    expect(progress.onTrack).toBe(true);
    expect(progress.overdue).toBe(false);
    expect(progress.pct).toBeCloseTo(1500 / 1800);
  });

  it("still reports an actual rate when a start date exists", () => {
    const goal: GoalInput = { targetValue: 100, startsOn: "2024-03-01" };
    const progress = computeGoalProgress(goal, 30, { today: TODAY });
    expect(progress.daysElapsed).toBe(15);
    expect(progress.actualRate).toBeCloseTo(2);
  });

  it("works with neither a start nor a due date", () => {
    const progress = computeGoalProgress({ targetValue: 10 }, 4, { today: TODAY });
    expect(progress.pct).toBeCloseTo(0.4);
    expect(progress.onTrack).toBe(true);
    expect(progress.daysElapsed).toBeNull();
    expect(progress.actualRate).toBeNull();
  });
});

describe("computeGoalProgress — deadline passed", () => {
  it("is overdue and off track once the due date is behind us", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 80, { today: "2024-06-09" });
    expect(progress.overdue).toBe(true);
    expect(progress.onTrack).toBe(false);
    expect(progress.daysRemaining).toBe(0);
    // No days left, so there is no rate that would finish on time.
    expect(progress.requiredRate).toBeNull();
    expect(progress.elapsedPct).toBe(1);
  });

  it("treats the due date itself as the last usable day", () => {
    const progress = computeGoalProgress(HUNDRED_DAY_GOAL, 80, { today: "2024-06-08" });
    expect(progress.overdue).toBe(false);
    expect(progress.daysRemaining).toBe(1);
    expect(progress.requiredRate).toBe(20);
    expect(progress.elapsedPct).toBe(1);
    expect(progress.onTrack).toBe(false);
  });
});

describe("computeGoalProgress — decreasing goals", () => {
  it("measures progress from a baseline down to the target", () => {
    // Lose weight: 85kg -> 75kg, currently 80kg = halfway.
    const goal: GoalInput = {
      targetValue: 75,
      direction: "decrease",
      baselineValue: 85,
      startsOn: "2024-03-01",
      dueOn: "2024-06-08",
    };
    const progress = computeGoalProgress(goal, 80, { today: TODAY });
    expect(progress.pct).toBeCloseTo(0.5);
    expect(progress.complete).toBe(false);
    expect(progress.remaining).toBe(5);
    expect(progress.onTrack).toBe(true); // 50% done, 15% elapsed
  });

  it("is complete once the value drops to or below the target", () => {
    const goal: GoalInput = { targetValue: 75, direction: "down", baselineValue: 85 };
    expect(computeGoalProgress(goal, 75, { today: TODAY }).complete).toBe(true);
    expect(computeGoalProgress(goal, 70, { today: TODAY }).complete).toBe(true);
    expect(computeGoalProgress(goal, 76, { today: TODAY }).complete).toBe(false);
  });

  it("does not report progress for moving the wrong way", () => {
    const goal: GoalInput = { targetValue: 75, direction: "decrease", baselineValue: 85 };
    const progress = computeGoalProgress(goal, 90, { today: TODAY });
    expect(progress.pct).toBe(0);
    expect(progress.pctRaw).toBeLessThan(0);
  });

  it("defaults the baseline to the current value when none is given", () => {
    const goal: GoalInput = { targetValue: 75, direction: "decrease" };
    const progress = computeGoalProgress(goal, 80, { today: TODAY });
    expect(progress.baseline).toBe(80);
    expect(progress.pct).toBe(0);
    expect(progress.remaining).toBe(5);
  });

  it("accepts up/down as aliases for increase/decrease", () => {
    expect(computeGoalProgress({ targetValue: 10, direction: "up" }, 5).direction).toBe("increase");
    expect(computeGoalProgress({ targetValue: 10, direction: "down" }, 5).direction).toBe(
      "decrease",
    );
    expect(computeGoalProgress({ targetValue: 10 }, 5).direction).toBe("increase");
  });
});

describe("computeGoalProgress — degenerate input", () => {
  it("handles a zero target without dividing by zero", () => {
    const atZero = computeGoalProgress({ targetValue: 0, direction: "increase" }, 0);
    expect(Number.isFinite(atZero.pct)).toBe(true);
    expect(atZero.pct).toBe(1);
    expect(atZero.complete).toBe(true);

    const belowZero = computeGoalProgress(
      { targetValue: 0, direction: "decrease", baselineValue: 0 },
      5,
    );
    expect(Number.isFinite(belowZero.pct)).toBe(true);
    expect(belowZero.pct).toBe(0);
  });

  it("handles a baseline equal to the target", () => {
    const progress = computeGoalProgress(
      { targetValue: 50, direction: "increase", baselineValue: 50 },
      50,
    );
    expect(progress.pct).toBe(1);
    expect(Number.isNaN(progress.pct)).toBe(false);
  });

  it("handles a due date before the start date", () => {
    const progress = computeGoalProgress(
      { targetValue: 10, startsOn: "2024-03-10", dueOn: "2024-03-01" },
      0,
      { today: TODAY },
    );
    expect(progress.elapsedPct).toBe(1);
    expect(progress.overdue).toBe(true);
    expect(progress.onTrack).toBe(false);
  });

  it("treats a non-finite current value as zero", () => {
    const progress = computeGoalProgress({ targetValue: 100 }, NaN);
    expect(progress.current).toBe(0);
    expect(progress.pct).toBe(0);
  });

  it("keeps pct between 0 and 1 across a sweep of values", () => {
    for (let current = -50; current <= 200; current += 7) {
      const progress = computeGoalProgress(HUNDRED_DAY_GOAL, current, { today: TODAY });
      expect(progress.pct).toBeGreaterThanOrEqual(0);
      expect(progress.pct).toBeLessThanOrEqual(1);
    }
  });
});

describe("computeGoalProgressFromPoints", () => {
  it("resolves the source then computes progress in one call", () => {
    // "Save £5,000": account balance aggregation, minor units.
    const transactions: SourcePoint[] = [
      { date: "2024-03-02", value: 100000 },
      { date: "2024-03-09", value: 150000 },
    ];
    const progress = computeGoalProgressFromPoints(
      { targetValue: 500000, direction: "increase", startsOn: "2024-03-01", dueOn: "2024-12-31" },
      "balance",
      transactions,
      { today: TODAY, openingValue: 50000 },
    );
    expect(progress.current).toBe(300000);
    expect(progress.pct).toBeCloseTo(0.6);
    expect(progress.onTrack).toBe(true);
  });

  it('supports the "meditate 100 days straight" streak goal', () => {
    const points: SourcePoint[] = Array.from({ length: 12 }, (_, i) => ({
      date: `2024-03-${String(4 + i).padStart(2, "0")}`,
    }));
    const progress = computeGoalProgressFromPoints(
      { targetValue: 100, direction: "increase" },
      "streak",
      points,
      { today: TODAY },
    );
    expect(progress.current).toBe(12);
    expect(progress.pct).toBeCloseTo(0.12);
    expect(progress.hasDeadline).toBe(false);
  });

  it('supports the "hit 1800 rating" latest goal', () => {
    const points: SourcePoint[] = [
      { date: "2024-01-01", value: 1450 },
      { date: "2024-03-10", value: 1720 },
      { date: "2024-02-01", value: 1600 },
    ];
    const progress = computeGoalProgressFromPoints(
      { targetValue: 1800, direction: "increase", baselineValue: 1400 },
      "latest",
      points,
      { today: TODAY },
    );
    expect(progress.current).toBe(1720);
    expect(progress.pct).toBeCloseTo(320 / 400);
  });

  it('supports the "bench 100kg" max goal', () => {
    const sets: SourcePoint[] = [
      { date: "2024-02-01", value: 80 },
      { date: "2024-03-01", value: 92.5 },
      { date: "2024-03-10", value: 90 },
    ];
    const progress = computeGoalProgressFromPoints(
      { targetValue: 100, direction: "increase", baselineValue: 80 },
      "max",
      sets,
      { today: TODAY },
    );
    // The most recent session was lighter, but the PR still stands.
    expect(progress.current).toBe(92.5);
    expect(progress.pct).toBeCloseTo(0.625);
  });
});

describe("reachedOn", () => {
  const points = [["2026-01-01", 4], ["2026-01-05", 6], ["2026-01-09", 3]].map(([date, value]) => ({ date: date as string, value: value as number }));
  it("is the day a running total got there, as things stood on `today`", () => {
    const goal = { targetValue: 10, direction: "increase" as const, status: "active" as const };
    expect(reachedOn(goal, "sum", points, { today: "2026-02-01" })).toBe("2026-01-05");
    expect(reachedOn(goal, "sum", points, { today: "2026-01-04" })).toBeNull();
    expect(reachedOn({ ...goal, targetValue: 99, status: "achieved" }, "sum", points, { today: "2026-02-01" })).toBeNull();
    expect(reachedOn(goal, "sum", [], { today: "2026-02-01" })).toBeNull();
  });
  it("works downwards, and having no readings isn't reaching it", () => {
    const goal = { targetValue: 3, direction: "decrease" as const, status: "active" as const };
    expect(reachedOn(goal, "latest", points, { today: "2026-02-01" })).toBe("2026-01-09");
    expect(reachedOn(goal, "latest", [], { today: "2026-02-01" })).toBeNull();
  });
});
