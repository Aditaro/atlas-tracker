import { describe, expect, it } from "vitest";

import { computeBreakHabitStats } from "./break-habits";
import { habitInputSchema, slipInputSchema } from "./habits-shared";

describe("computeBreakHabitStats", () => {
  it("derives a clean streak for a quit habit with no slips", () => {
    const result = computeBreakHabitStats(
      { mode: "quit", startDate: "2024-03-01", today: "2024-03-10" },
      [],
    );

    expect(result).toEqual({
      currentCleanStreak: 9,
      daysSinceLastSlip: null,
      bestStreak: 9,
      todayCount: 0,
      dailyCap: null,
    });
  });

  it("recomputes current and best streaks from unordered backfilled slips", () => {
    const options = {
      mode: "quit",
      startDate: "2024-03-01",
      today: "2024-03-10",
    } as const;
    const slips = [
      { date: "2024-03-08" },
      { date: "2024-03-03" },
      { date: "2024-03-08" },
    ];

    expect(computeBreakHabitStats(options, slips)).toMatchObject({
      currentCleanStreak: 1,
      daysSinceLastSlip: 2,
      bestStreak: 4,
    });

    expect(
      computeBreakHabitStats(options, [...slips, { date: "2024-03-09" }]),
    ).toMatchObject({
      currentCleanStreak: 0,
      daysSinceLastSlip: 1,
      bestStreak: 4,
    });
  });

  it("resets a quit streak immediately for a slip today", () => {
    const result = computeBreakHabitStats(
      { mode: "quit", startDate: "2024-03-01", today: "2024-03-10" },
      [{ date: "2024-03-10" }],
    );

    expect(result.currentCleanStreak).toBe(0);
    expect(result.bestStreak).toBe(9);
    expect(result.daysSinceLastSlip).toBe(0);
    expect(result.todayCount).toBe(1);
  });

  it("counts limit occurrences against the cap and resets only on over-cap days", () => {
    const result = computeBreakHabitStats(
      {
        mode: "limit",
        dailyCap: 2,
        startDate: "2024-03-01",
        today: "2024-03-05",
      },
      [
        { date: "2024-03-01" },
        { date: "2024-03-02" },
        { date: "2024-03-02" },
        { date: "2024-03-02" },
        { date: "2024-03-03" },
        { date: "2024-03-03" },
        { date: "2024-03-05" },
      ],
    );

    // Only 2024-03-02 (3 > cap 2) is over the limit; today's single use is
    // within it, so the streak (03-03, 03-04) is intact.
    expect(result).toEqual({
      currentCleanStreak: 2,
      daysSinceLastSlip: 0,
      bestStreak: 2,
      todayCount: 1,
      dailyCap: 2,
    });
  });

  it("resets a limit streak when today's occurrences exceed the cap", () => {
    const result = computeBreakHabitStats(
      {
        mode: "limit",
        dailyCap: 1,
        startDate: "2024-03-01",
        today: "2024-03-05",
      },
      [{ date: "2024-03-05" }, { date: "2024-03-05" }],
    );

    expect(result.currentCleanStreak).toBe(0);
    expect(result.bestStreak).toBe(4);
    expect(result.todayCount).toBe(2);
  });

  it("ignores slips outside the habit's active history", () => {
    const result = computeBreakHabitStats(
      { mode: "quit", startDate: "2024-03-01", today: "2024-03-02" },
      [{ date: "2024-02-28" }, { date: "2024-03-03" }],
    );

    expect(result.currentCleanStreak).toBe(1);
    expect(result.daysSinceLastSlip).toBeNull();
    expect(result.todayCount).toBe(0);
  });
});

describe("break habit input validation", () => {
  it("keeps build as the default and requires a cap for limit habits", () => {
    expect(
      habitInputSchema.parse({ name: "Read", schedule: { kind: "daily" } }).kind,
    ).toBe("build");

    const input = {
      name: "Snacking",
      kind: "break",
      breakMode: "limit",
      schedule: { kind: "daily" },
    };
    expect(habitInputSchema.safeParse(input).success).toBe(false);
    expect(
      habitInputSchema.safeParse({ ...input, dailyCap: 2 }).success,
    ).toBe(true);
  });

  it("requires a reflection note and allows trigger and mood to be omitted", () => {
    const input = {
      id: "00000000-0000-4000-8000-000000000000",
      habitId: "00000000-0000-4000-8000-000000000001",
      date: "2024-03-10",
    };
    expect(slipInputSchema.safeParse({ ...input, note: " " }).success).toBe(false);
    expect(slipInputSchema.safeParse({ ...input, note: "Stress" }).success).toBe(true);
  });
});
