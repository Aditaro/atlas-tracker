import { describe, expect, it } from "vitest";

import {
  averageRir,
  displayEffort,
  effortSummary,
  HARD_RIR,
  hasAnyEffort,
  isHardSet,
  MIN_RATED,
  rirOf,
  SCALE_BOUNDS,
  stepEffort,
  toScale,
  type EffortScale,
} from "./effort";
import type { SetKind } from "./sets";

const rated = (
  rpe: number | null,
  effortScale: EffortScale | null,
  over: { kind?: SetKind; completed?: boolean } = {},
) => ({
  rpe,
  effortScale,
  kind: over.kind ?? ("normal" as SetKind),
  completed: over.completed ?? true,
});

describe("rirOf", () => {
  it("passes an RIR rating through", () => {
    expect(rirOf({ rpe: 2, effortScale: "rir" })).toBe(2);
  });

  it("converts RPE to RIR", () => {
    expect(rirOf({ rpe: 8, effortScale: "rpe" })).toBe(2);
    expect(rirOf({ rpe: 10, effortScale: "rpe" })).toBe(0);
  });

  it("reads a scale-less rating as RPE — that is what legacy rows are", () => {
    // The column was called `rpe` before the scale existed. The 742 seeded
    // sets are exactly this case.
    expect(rirOf({ rpe: 8, effortScale: null })).toBe(2);
  });

  it("treats zero as a rating, not as absent", () => {
    // A set taken to failure is RIR 0. Falsy checks lose it.
    expect(rirOf({ rpe: 0, effortScale: "rir" })).toBe(0);
  });

  it("returns null for an unrated set", () => {
    expect(rirOf({ rpe: null, effortScale: null })).toBeNull();
    expect(rirOf({ rpe: null, effortScale: "rir" })).toBeNull();
    expect(rirOf(null)).toBeNull();
  });

  it("round-trips through the display scale", () => {
    for (const scale of ["rir", "rpe"] as const) {
      for (const rir of [0, 1, 2, 3, 4]) {
        expect(rirOf({ rpe: toScale(scale, rir), effortScale: scale })).toBe(rir);
      }
    }
  });

  it("puts a history mixing both scales onto one axis", () => {
    // The whole reason for an internal unit: these are the same effort.
    expect(rirOf({ rpe: 2, effortScale: "rir" })).toBe(
      rirOf({ rpe: 8, effortScale: "rpe" }),
    );
  });
});

describe("displayEffort", () => {
  it("converts a stored rating into the scale on screen", () => {
    // RPE 8 and RIR 2 are the same set. Showing "8" under an RIR header — and
    // writing it back as RIR 8 — would turn a near-maximal set into an easy
    // one with nobody touching it.
    expect(displayEffort({ rpe: 8, effortScale: "rpe" }, "rir")).toBe(2);
    expect(displayEffort({ rpe: 2, effortScale: "rir" }, "rpe")).toBe(8);
  });

  it("leaves a rating alone when the scale already matches", () => {
    expect(displayEffort({ rpe: 2, effortScale: "rir" }, "rir")).toBe(2);
    expect(displayEffort({ rpe: 8, effortScale: "rpe" }, "rpe")).toBe(8);
  });

  it("reads a scale-less legacy rating as RPE", () => {
    expect(displayEffort({ rpe: 8, effortScale: null }, "rir")).toBe(2);
  });

  it("survives a round trip in either direction", () => {
    for (const stored of ["rir", "rpe"] as const) {
      for (const shown of ["rir", "rpe"] as const) {
        for (const rir of [0, 1, 2, 3, 4]) {
          const value = toScale(stored, rir);
          const displayed = displayEffort({ rpe: value, effortScale: stored }, shown)!;
          // Re-saving what is on screen, in the scale it is shown in, must
          // mean exactly what it did before.
          expect(rirOf({ rpe: displayed, effortScale: shown })).toBe(rir);
        }
      }
    }
  });

  it("keeps an unrated set unrated", () => {
    expect(displayEffort({ rpe: null, effortScale: null }, "rir")).toBeNull();
  });
});

describe("isHardSet", () => {
  it("counts a set at or under the threshold", () => {
    expect(isHardSet({ rpe: HARD_RIR, effortScale: "rir" })).toBe(true);
    expect(isHardSet({ rpe: HARD_RIR + 1, effortScale: "rir" })).toBe(false);
  });

  it("does not count an unrated set as hard", () => {
    expect(isHardSet({ rpe: null, effortScale: null })).toBe(false);
  });
});

describe("averageRir", () => {
  const five = Array.from({ length: MIN_RATED }, () => rated(2, "rir"));

  it("averages once there are enough ratings to mean something", () => {
    expect(averageRir(five)).toBe(2);
  });

  it("refuses to average a single tap", () => {
    expect(averageRir([rated(1, "rir")])).toBeNull();
  });

  it("ignores warm-ups and unticked sets", () => {
    const polluted = [
      ...five,
      rated(5, "rir", { kind: "warmup" }),
      rated(5, "rir", { completed: false }),
    ];
    expect(averageRir(polluted)).toBe(2);
  });

  it("mixes the two scales correctly", () => {
    // RIR 2 and RPE 8 are the same effort, so the mean is 2, not 5.
    const mixed = [
      rated(2, "rir"), rated(8, "rpe"), rated(2, "rir"),
      rated(8, "rpe"), rated(2, "rir"),
    ];
    expect(averageRir(mixed)).toBe(2);
  });
});

describe("effortSummary", () => {
  it("separates how much you did from how hard it was", () => {
    const sets = [
      rated(1, "rir"), rated(2, "rir"), rated(3, "rir"),
      rated(4, "rir"), rated(5, "rir"),
    ];
    const summary = effortSummary(sets);
    expect(summary.rated).toBe(5);
    expect(summary.hard).toBe(3);
    expect(summary.hardShare).toBeCloseTo(0.6, 6);
  });

  it("does not count unrated sets against the share", () => {
    const summary = effortSummary([
      rated(1, "rir"),
      rated(null, null),
      rated(null, null),
    ]);
    expect(summary.rated).toBe(1);
    expect(summary.hardShare).toBe(1);
  });

  it("reports null rather than zero when nothing was rated", () => {
    const summary = effortSummary([rated(null, null)]);
    expect(summary.hardShare).toBeNull();
    expect(summary.averageRir).toBeNull();
  });
});

describe("hasAnyEffort", () => {
  it("decides whether the column is worth showing", () => {
    expect(hasAnyEffort([{ rpe: null, effortScale: null }])).toBe(false);
    expect(hasAnyEffort([{ rpe: 0, effortScale: "rir" }])).toBe(true);
  });
});

describe("stepEffort", () => {
  it("starts at the easy end going up and the hard end coming down", () => {
    expect(stepEffort("rir", null, 1)).toBe(SCALE_BOUNDS.rir.min);
    expect(stepEffort("rir", null, -1)).toBe(SCALE_BOUNDS.rir.max);
  });

  it("clamps to the scale's bounds", () => {
    expect(stepEffort("rir", 0, -1)).toBe(0);
    expect(stepEffort("rir", 5, 1)).toBe(5);
    expect(stepEffort("rpe", 6, -1)).toBe(6);
    expect(stepEffort("rpe", 10, 1)).toBe(10);
  });

  it("steps by one inside them", () => {
    expect(stepEffort("rpe", 8, 1)).toBe(9);
    expect(stepEffort("rir", 3, -1)).toBe(2);
  });
});
