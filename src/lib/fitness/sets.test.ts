import { describe, expect, it } from "vitest";

import {
  buildSets,
  completedWorkSets,
  modeForKind,
  perSideReps,
  phaseOf,
  readSession,
  repStep,
  resolveMode,
  sessionsFor,
  stallCount,
  volumeOf,
  workSetsOf,
  type LoggedSet,
  type SessionTarget,
} from "./sets";

/** A completed reps set. Overrides last so any field can be changed. */
const set = (over: Partial<LoggedSet> = {}): LoggedSet => ({
  setIndex: 0,
  kind: "normal",
  reps: 8,
  weightKg: 80,
  distanceM: null,
  durationS: null,
  completed: true,
  ...over,
});

const target = (over: Partial<SessionTarget> = {}): SessionTarget => ({
  mode: "reps",
  sets: 3,
  reps: 8,
  weightKg: 80,
  ...over,
});

describe("phase", () => {
  it("treats only warmup as prep", () => {
    expect(phaseOf({ kind: "warmup" })).toBe("warmup");
    expect(phaseOf({ kind: "normal" })).toBe("work");
  });

  it("counts drop and failure sets as work — they were performed", () => {
    expect(phaseOf({ kind: "drop" })).toBe("work");
    expect(phaseOf({ kind: "failure" })).toBe("work");
  });

  it("filters warm-ups out of a set list", () => {
    const sets = [set({ kind: "warmup" }), set(), set({ kind: "drop" })];
    expect(workSetsOf(sets)).toHaveLength(2);
  });
});

describe("mode", () => {
  it("derives a default from the exercise kind", () => {
    expect(modeForKind("strength")).toBe("reps");
    expect(modeForKind("cardio")).toBe("cardio");
    expect(modeForKind("duration")).toBe("time");
    // A stretch is held, not repped.
    expect(modeForKind("mobility")).toBe("time");
  });

  it("lets a routine entry override the exercise kind", () => {
    // A plank filed as `strength` still has to be loggable by time.
    expect(resolveMode("time", "strength")).toBe("time");
    expect(resolveMode(null, "strength")).toBe("reps");
    expect(resolveMode(undefined, "cardio")).toBe("cardio");
  });
});

describe("per-side", () => {
  it("steps a unilateral target in twos so both sides get the rep", () => {
    expect(repStep({ perSide: true })).toBe(2);
    expect(repStep({ perSide: false })).toBe(1);
    expect(repStep({})).toBe(1);
  });

  it("splits a logged total", () => {
    expect(perSideReps(16)).toBe(8);
  });
});

describe("readSession", () => {
  it("passes a session where every set hit its target", () => {
    const verdict = readSession({
      sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2 })],
      target: target(),
    });
    expect(verdict.ok).toBe(true);
    expect(verdict.weightKg).toBe(80);
    expect(verdict.count).toBe(3);
  });

  it("counts a set logged with fewer reps as a miss", () => {
    const verdict = readSession({
      sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2, reps: 6 })],
      target: target(),
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.low).toBe(6);
  });

  it("counts a set that was never ticked as a miss, not as absent", () => {
    const verdict = readSession({
      sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2, completed: false })],
      target: target(),
    });
    expect(verdict.ok).toBe(false);
    expect(verdict.reps).toEqual([8, 8, 0]);
  });

  it("counts fewer sets than prescribed as a miss", () => {
    const verdict = readSession({
      sets: [set(), set({ setIndex: 1 })],
      target: target({ sets: 3 }),
    });
    expect(verdict.ok).toBe(false);
  });

  it("ignores warm-ups entirely — an unticked one cannot poison the verdict", () => {
    const verdict = readSession({
      sets: [
        set({ kind: "warmup", reps: 5, weightKg: 40, completed: false }),
        set({ setIndex: 1 }),
        set({ setIndex: 2 }),
        set({ setIndex: 3 }),
      ],
      target: target(),
    });
    expect(verdict.ok).toBe(true);
    // And the warm-up's lighter load must not be what `weightKg` reports.
    expect(verdict.weightKg).toBe(80);
    expect(verdict.count).toBe(3);
  });

  it("reports the final set separately, for Greyskull's AMRAP", () => {
    const verdict = readSession({
      sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2, reps: 17 })],
      target: target(),
    });
    expect(verdict.amrap).toBe(17);
    expect(verdict.ok).toBe(true);
  });

  it("never passes a session with no target to judge against", () => {
    const verdict = readSession({ sets: [set()], target: null });
    expect(verdict.goal).toBe(0);
    expect(verdict.ok).toBe(false);
  });

  it("judges an entry with no target against the fallback plan", () => {
    // Freestyle and imported sessions store no target. Scoring them all as
    // misses would produce a deload nobody earned.
    const verdict = readSession(
      { sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2 })], target: null },
      target(),
    );
    expect(verdict.ok).toBe(true);
  });

  it("does not hold an entry with no target to today's set count", () => {
    // Imported or pre-routine history did what it did. Judging its set count
    // against a plan written afterwards scores a whole history as misses and
    // produces a deload nobody earned.
    const verdict = readSession(
      { sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2 })], target: null },
      target({ sets: 5 }),
    );
    expect(verdict.ok).toBe(true);
  });

  it("still holds an entry to the set count IT stored", () => {
    const verdict = readSession({
      sets: [set(), set({ setIndex: 1 })],
      target: target({ sets: 4 }),
    });
    expect(verdict.ok).toBe(false);
  });

  it("prefers a stored target over the fallback", () => {
    const verdict = readSession(
      { sets: [set({ reps: 5 })], target: target({ sets: 1, reps: 5 }) },
      target({ sets: 1, reps: 12 }),
    );
    expect(verdict.goal).toBe(5);
    expect(verdict.ok).toBe(true);
  });

  it("reads a timed session against its duration", () => {
    const timed = (durationS: number, completed = true): LoggedSet =>
      set({ reps: null, weightKg: 0, durationS, completed });
    const verdict = readSession({
      sets: [timed(45), timed(45), timed(30)],
      target: { mode: "time", sets: 3, durationS: 45 },
    });
    expect(verdict.mode).toBe("time");
    expect(verdict.held).toEqual([45, 45, 30]);
    expect(verdict.ok).toBe(false);
  });
});

describe("sessionsFor", () => {
  const history = [
    { date: "2026-08-01", sets: [set(), set({ setIndex: 1 })], target: target({ sets: 2 }) },
    // Nothing performed — must not appear as a session at all.
    { date: "2026-08-05", sets: [set({ completed: false })], target: target() },
    { date: "2026-08-08", sets: [set({ reps: 6 })], target: target({ sets: 1 }) },
  ];

  it("skips sessions where nothing was actually performed", () => {
    const sessions = sessionsFor(history);
    expect(sessions.map((s) => s.date)).toEqual(["2026-08-01", "2026-08-08"]);
  });

  it("does not count a warm-up-only session as performed", () => {
    const sessions = sessionsFor([
      { date: "2026-08-01", sets: [set({ kind: "warmup" })], target: target() },
    ]);
    expect(sessions).toHaveLength(0);
  });
});

describe("stallCount", () => {
  const miss = { ok: false, judgeable: true };
  const hit = { ok: true, judgeable: true };
  /** A session with no target — not evidence either way. */
  const unjudged = { ok: false, judgeable: false };

  it("counts misses back from the most recent", () => {
    expect(stallCount([hit, miss, miss])).toBe(2);
  });

  it("resets on the latest success", () => {
    expect(stallCount([miss, miss, hit])).toBe(0);
  });

  it("is zero for no history", () => {
    expect(stallCount([])).toBe(0);
  });

  it("skips sessions there was nothing to judge", () => {
    // Neither counted as a stall nor treated as resetting one.
    expect(stallCount([hit, unjudged, unjudged])).toBe(0);
    expect(stallCount([miss, unjudged, miss])).toBe(2);
  });

  it("never stalls on a history with no targets at all", () => {
    expect(stallCount([unjudged, unjudged, unjudged, unjudged])).toBe(0);
  });
});

describe("buildSets", () => {
  it("uses the target when there is no history", () => {
    const rows = buildSets(target());
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.reps === 8 && r.weightKg === 80)).toBe(true);
    expect(rows.every((r) => r.completed === false)).toBe(true);
  });

  it("lets the PRESCRIPTION win over what you lifted last time", () => {
    // The engine deloaded to 72.5 after three missed sessions. Prefilling last
    // week's 80 kg would put a weight in the rows that contradicts the reason
    // line printed right above them.
    const rows = buildSets(target({ weightKg: 72.5 }), [
      set({ weightKg: 80, reps: 8 }),
      set({ setIndex: 1, weightKg: 80, reps: 8 }),
      set({ setIndex: 2, weightKg: 80, reps: 5 }),
    ]);
    expect(rows.every((r) => r.weightKg === 72.5)).toBe(true);
  });

  it("does not prefill the set you failed as this week's plan", () => {
    // Last set fell to 5 reps. The target is still 8 — every row gets 8.
    const rows = buildSets(target(), [
      set({ reps: 8 }),
      set({ setIndex: 1, reps: 8 }),
      set({ setIndex: 2, reps: 5 }),
    ]);
    expect(rows.map((r) => r.reps)).toEqual([8, 8, 8]);
  });

  it("copies last session by position where the target is silent", () => {
    // Freestyle: no prescribed weight or reps, so last time fills the rows.
    const rows = buildSets({ mode: "reps", sets: 3 }, [
      set({ reps: 10, weightKg: 70 }),
      set({ setIndex: 1, reps: 9, weightKg: 70 }),
      set({ setIndex: 2, reps: 7, weightKg: 65 }),
    ]);
    expect(rows.map((r) => r.reps)).toEqual([10, 9, 7]);
    expect(rows.map((r) => r.weightKg)).toEqual([70, 70, 65]);
  });

  it("falls back to the last previous set when the plan has grown", () => {
    const rows = buildSets({ mode: "reps", sets: 4 }, [
      set({ reps: 10 }),
      set({ setIndex: 1, reps: 9 }),
    ]);
    expect(rows.map((r) => r.reps)).toEqual([10, 9, 9, 9]);
  });

  it("never seeds a duration from a rep count", () => {
    // The exercise used to be logged by reps and is now timed. Carrying the
    // old row over would prescribe an 8-second plank.
    const rows = buildSets({ mode: "time", sets: 2, durationS: 45 }, [
      set({ reps: 8, durationS: null }),
    ]);
    expect(rows.every((r) => r.durationS === 45)).toBe(true);
  });

  it("carries a previous duration when the target does not set one", () => {
    const rows = buildSets({ mode: "time", sets: 2 }, [
      set({ reps: null, durationS: 60, weightKg: 10 }),
    ]);
    expect(rows[0].durationS).toBe(60);
    expect(rows[0].weightKg).toBe(10);
  });

  it("prefills cardio from last time where the target is silent", () => {
    const rows = buildSets({ mode: "cardio", sets: 1 }, [
      set({ reps: null, weightKg: null, durationS: 2100, distanceM: 6000 }),
    ]);
    expect(rows[0]).toMatchObject({ durationS: 2100, distanceM: 6000 });
  });

  it("always builds at least one row", () => {
    expect(buildSets({ mode: "reps", sets: 0 })).toHaveLength(1);
  });
});

describe("summaries", () => {
  it("sums tonnage over completed work sets only", () => {
    const sets = [
      set({ kind: "warmup", reps: 5, weightKg: 40 }),
      set({ setIndex: 1, reps: 8, weightKg: 80 }),
      set({ setIndex: 2, reps: 8, weightKg: 80, completed: false }),
    ];
    expect(volumeOf(sets)).toBe(640);
    expect(completedWorkSets(sets)).toBe(1);
  });
});
