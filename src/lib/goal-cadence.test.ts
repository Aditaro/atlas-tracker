import { describe, expect, it } from "vitest";

import {
  cadenceProgress,
  checkinWeekStart,
  isValidCheckinWeek,
  milestoneStatus,
  monthCadenceResult,
  parseMonthParam,
  periodRange,
  summarizeCheckins,
  supportsCadence,
} from "./goal-cadence";

// 2026-12-17 is a Thursday; its week is Mon 12-14 .. Sun 12-20.
const today = "2026-12-17";

describe("periodRange", () => {
  it("uses a Monday-to-Sunday week and the calendar month", () => {
    expect(periodRange("weekly", today)).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(periodRange("monthly", today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("handles a Sunday as the last day of its week", () => {
    expect(periodRange("weekly", "2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });
});

describe("cadenceProgress", () => {
  const points = [
    { date: "2026-12-13" }, // last week: excluded
    { date: "2026-12-14" },
    { date: "2026-12-16" },
    { date: "2026-12-18" }, // future: excluded
  ];

  it("counts only this week's non-future points", () => {
    const result = cadenceProgress({ cadence: "weekly", target: 3, aggregation: "count", points, today });
    expect(result).toMatchObject({ current: 2, target: 3, met: false, remaining: 1, daysLeft: 4 });
    expect(result.pct).toBeCloseTo(2 / 3);
  });

  it("does not count a part-done habit log", () => {
    const result = cadenceProgress({ cadence: "weekly", target: 3, aggregation: "count", today, points: [{ date: "2026-12-14", value: 5, done: false }, { date: "2026-12-15", value: 10, done: true }] });
    expect(result.current).toBe(1);
  });

  it("sums values and clamps pct at 1 once the target is exceeded", () => {
    const result = cadenceProgress({
      cadence: "weekly", target: 30, aggregation: "sum", today,
      points: [{ date: "2026-12-14", value: 25 }, { date: "2026-12-15", value: 20 }],
    });
    expect(result).toMatchObject({ current: 45, met: true, remaining: 0, pct: 1 });
  });

  it("measures a month window and counts days left including today", () => {
    const result = cadenceProgress({ cadence: "monthly", target: 10, aggregation: "count", points, today });
    expect(result.current).toBe(3);
    expect(result.daysLeft).toBe(15);
  });

  it("reports zero progress with no points and never divides by a zero target", () => {
    expect(cadenceProgress({ cadence: "weekly", target: 3, aggregation: "count", points: [], today }).current).toBe(0);
    expect(cadenceProgress({ cadence: "weekly", target: 0, aggregation: "count", points, today }).pct).toBe(0);
  });
});

describe("supportsCadence", () => {
  it("only allows counted or summed habits", () => {
    expect(supportsCadence("habit", "count")).toBe(true);
    expect(supportsCadence("habit", "sum")).toBe(true);
    expect(supportsCadence("task", "count")).toBe(true);
    expect(supportsCadence("workout", "count")).toBe(true);
    expect(supportsCadence("workout", "sum")).toBe(false);
    expect(supportsCadence("habit", "streak")).toBe(false);
    expect(supportsCadence("metric_series", "latest")).toBe(false);
    expect(supportsCadence("account", "balance")).toBe(false);
  });
});

describe("check-in weeks", () => {
  it("keys a check-in by its Monday", () => {
    expect(checkinWeekStart("2026-12-17")).toBe("2026-12-14");
    expect(checkinWeekStart("2026-12-20")).toBe("2026-12-14");
  });

  it("accepts this and earlier Mondays only", () => {
    expect(isValidCheckinWeek("2026-12-14", today)).toBe(true);
    expect(isValidCheckinWeek("2026-12-07", today)).toBe(true);
    expect(isValidCheckinWeek("2026-12-21", today)).toBe(false); // future week
    expect(isValidCheckinWeek("2026-12-15", today)).toBe(false); // not a Monday
  });
});

describe("summarizeCheckins", () => {
  it("handles none, one and many in any order", () => {
    expect(summarizeCheckins([])).toEqual({ count: 0, averageConfidence: null, change: null });
    expect(summarizeCheckins([{ weekStart: "2026-12-07", confidence: 4 }])).toEqual({
      count: 1, averageConfidence: 4, change: null,
    });
    expect(
      summarizeCheckins([
        { weekStart: "2026-12-14", confidence: 2 },
        { weekStart: "2026-12-01", confidence: 4 },
        { weekStart: "2026-12-07", confidence: 3 },
      ]),
    ).toEqual({ count: 3, averageConfidence: 3, change: -2 });
  });
});

describe("milestoneStatus", () => {
  it("is done when completed, otherwise by due date", () => {
    expect(milestoneStatus({ dueOn: "2026-12-01", doneOn: "2026-12-02" }, today)).toBe("done");
    expect(milestoneStatus({ dueOn: "2026-12-16", doneOn: null }, today)).toBe("overdue");
    expect(milestoneStatus({ dueOn: "2026-12-17", doneOn: null }, today)).toBe("upcoming");
  });
});

describe("month look-back", () => {
  const pts = (...d: string[]) => d.map((date) => ({ date, value: 1 }));
  it("parses only YYYY-MM", () => {
    expect(parseMonthParam("2026-11")).toBe("2026-11-01");
    expect(parseMonthParam("2026-13")).toBeNull();
    expect(parseMonthParam("nov")).toBeNull();
    expect(parseMonthParam(undefined)).toBeNull();
  });
  it("scores a finished month against a monthly target", () => {
    const r = monthCadenceResult({ cadence: "monthly", target: 3, aggregation: "count", points: pts("2026-11-02", "2026-11-09", "2026-12-01"), monthStart: "2026-11-01", today });
    expect(r).toEqual({ met: 0, total: 1, current: 2, inProgress: false });
  });
  it("counts finished weeks and leaves the running unmet week out", () => {
    // Nov Mondays: 2, 9, 16, 23, 30. Hit weeks of the 2nd and 9th only.
    const r = monthCadenceResult({ cadence: "weekly", target: 1, aggregation: "count", points: pts("2026-11-03", "2026-11-10"), monthStart: "2026-11-01", today });
    expect(r).toMatchObject({ met: 2, total: 5, inProgress: false });
    // December so far: week of 12-07 missed, week of 12-14 is running with no activity -> not counted as a miss.
    const d = monthCadenceResult({ cadence: "weekly", target: 1, aggregation: "count", points: [], monthStart: "2026-12-01", today });
    expect(d).toMatchObject({ met: 0, total: 1, inProgress: true });
  });
  it("ignores a month that has not started", () => {
    expect(monthCadenceResult({ cadence: "monthly", target: 1, aggregation: "count", points: [], monthStart: "2027-01-01", today }).total).toBe(0);
  });
});
