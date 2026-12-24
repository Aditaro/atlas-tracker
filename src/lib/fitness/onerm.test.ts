import { describe, expect, it } from "vitest";

import {
  best1RM,
  bestSetOf,
  estimate1RM,
  estimateSeries,
  isEstimateRecord,
  loadForReps,
  REP_CAP,
} from "./onerm";
import type { LoggedEntry, LoggedSet } from "./sets";

const set = (over: Partial<LoggedSet> = {}): LoggedSet => ({
  setIndex: 0,
  kind: "normal",
  reps: 8,
  weightKg: 100,
  distanceM: null,
  durationS: null,
  completed: true,
  ...over,
});

describe("estimate1RM", () => {
  it("uses Epley by default", () => {
    // 100 × (1 + 8/30) = 126.666… → 126.7
    expect(estimate1RM(100, 8)).toBe(126.7);
  });

  it("returns a single-rep set unchanged — that is a measurement", () => {
    expect(estimate1RM(140, 1)).toBe(140);
    expect(estimate1RM(140, 1, "brzycki")).toBe(140);
  });

  it("diverges more as reps rise — which is why REP_CAP exists", () => {
    const spreadAt = (reps: number) => {
      const all = (["epley", "brzycki", "lombardi"] as const).map(
        (f) => estimate1RM(100, reps, f)!,
      );
      return Math.max(...all) - Math.min(...all);
    };
    // Close enough to be interchangeable near a true max…
    expect(spreadAt(3)).toBeLessThan(0.08 * 100);
    // …and far enough apart at the cap that a fourth formula would be a coin toss.
    expect(spreadAt(REP_CAP)).toBeGreaterThan(spreadAt(3) * 2);
  });

  it("refuses to guess above the rep cap", () => {
    expect(estimate1RM(60, REP_CAP)).not.toBeNull();
    expect(estimate1RM(60, REP_CAP + 1)).toBeNull();
  });

  it("returns null rather than a number for input it cannot use", () => {
    expect(estimate1RM(0, 5)).toBeNull();
    expect(estimate1RM(-10, 5)).toBeNull();
    expect(estimate1RM(100, 0)).toBeNull();
    expect(estimate1RM(null, 5)).toBeNull();
    expect(estimate1RM(100, null)).toBeNull();
    expect(estimate1RM(Number.NaN, 5)).toBeNull();
    expect(estimate1RM(Number.POSITIVE_INFINITY, 5)).toBeNull();
  });

  it("ignores a bodyweight set, which has no load to estimate from", () => {
    expect(estimate1RM(0, 20)).toBeNull();
  });
});

describe("bestSetOf", () => {
  it("picks the highest estimate and names the set behind it", () => {
    const best = bestSetOf([
      set({ weightKg: 100, reps: 5 }), // 116.7
      set({ setIndex: 1, weightKg: 120, reps: 3 }), // 132.0
      set({ setIndex: 2, weightKg: 110, reps: 3 }), // 121.0
    ]);
    expect(best).toEqual({ estimateKg: 132, weightKg: 120, reps: 3 });
  });

  it("ignores warm-ups and unticked sets", () => {
    const best = bestSetOf([
      set({ kind: "warmup", weightKg: 200, reps: 5 }),
      set({ setIndex: 1, weightKg: 200, reps: 5, completed: false }),
      set({ setIndex: 2, weightKg: 100, reps: 5 }),
    ]);
    expect(best?.weightKg).toBe(100);
  });

  it("returns null when nothing in the entry can produce an estimate", () => {
    expect(bestSetOf([set({ reps: null, weightKg: null, durationS: 60 })])).toBeNull();
    expect(bestSetOf([])).toBeNull();
  });
});

describe("series and records", () => {
  const entry = (date: string, weightKg: number, reps: number): LoggedEntry => ({
    date,
    target: null,
    sets: [set({ weightKg, reps })],
  });

  const history = [
    entry("2026-06-01", 90, 5),
    entry("2026-07-01", 100, 5),
    entry("2026-08-01", 95, 5),
  ];

  it("produces one point per session that yielded an estimate", () => {
    expect(estimateSeries(history).map((p) => p.date)).toEqual([
      "2026-06-01",
      "2026-07-01",
      "2026-08-01",
    ]);
  });

  it("skips sessions with nothing estimable rather than emitting a gap", () => {
    const withCardio = [
      ...history,
      { date: "2026-08-10", target: null, sets: [set({ reps: null, weightKg: null, durationS: 1800 })] },
    ];
    expect(estimateSeries(withCardio)).toHaveLength(3);
  });

  it("reports the all-time best with its source set", () => {
    expect(best1RM(history)).toMatchObject({
      date: "2026-07-01",
      weightKg: 100,
      reps: 5,
    });
  });

  it("detects a record against history that excludes the new session", () => {
    const record = isEstimateRecord(history, [set({ weightKg: 110, reps: 5 })]);
    expect(record).toMatchObject({ weightKg: 110, reps: 5 });
    expect(record!.previousKg).toBe(best1RM(history)!.estimateKg);
  });

  it("is not a record when it merely matches the previous best", () => {
    const best = best1RM(history)!;
    expect(isEstimateRecord(history, [set({ weightKg: best.weightKg, reps: best.reps })]))
      .toBeNull();
  });

  it("treats the first ever estimate as a record from zero", () => {
    expect(isEstimateRecord([], [set({ weightKg: 60, reps: 5 })])).toMatchObject({
      previousKg: 0,
    });
  });
});

describe("loadForReps", () => {
  it("inverts the estimate", () => {
    const oneRm = estimate1RM(100, 8)!;
    expect(loadForReps(oneRm, 8)).toBeCloseTo(100, 1);
  });

  it("returns the max itself for a single rep", () => {
    expect(loadForReps(140, 1)).toBe(140);
  });

  it("refuses beyond the rep cap, matching estimate1RM", () => {
    expect(loadForReps(140, REP_CAP + 1)).toBeNull();
    expect(loadForReps(0, 5)).toBeNull();
  });
});
