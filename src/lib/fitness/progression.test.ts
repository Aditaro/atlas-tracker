import { describe, expect, it } from "vitest";

import {
  applyPrescription,
  DELOAD_AFTER,
  defaultIncrementKg,
  MAX_BODYWEIGHT_SETS,
  nextPrescription,
  policyFor,
  POLICIES_FOR,
  type PrescriptionInput,
} from "./progression";
import type { LoggedEntry, LoggedSet, SessionTarget } from "./sets";

/* ------------------------------------------------------------- fixtures */

const set = (over: Partial<LoggedSet> = {}): LoggedSet => ({
  setIndex: 0,
  kind: "normal",
  reps: 5,
  weightKg: 100,
  distanceM: null,
  durationS: null,
  completed: true,
  ...over,
});

/** A session of `n` identical sets against `target`. */
function session(
  date: string,
  target: SessionTarget,
  sets: Partial<LoggedSet>[],
): LoggedEntry {
  return {
    date,
    target,
    sets: sets.map((s, i) => set({ setIndex: i, ...s })),
  };
}

const LINEAR: PrescriptionInput = {
  mode: "reps",
  sets: 3,
  reps: 5,
  weightKg: 100,
  policy: "linear",
  bodyPart: "chest",
};

/** `n` consecutive sessions that all fell short. */
function missedRun(plan: PrescriptionInput, n: number): LoggedEntry[] {
  return Array.from({ length: n }, (_, i) =>
    session(`2026-08-0${i + 1}`, plan, [
      { reps: 5 },
      { reps: 5 },
      { reps: 3 }, // last set short — a miss
    ]),
  );
}

/* --------------------------------------------------------------- policy */

describe("policyFor", () => {
  it("prefers the entry override over the routine default", () => {
    expect(policyFor("greyskull", "linear", "reps")).toBe("greyskull");
  });

  it("falls back to the routine default", () => {
    expect(policyFor(null, "double", "reps")).toBe("double");
  });

  it("defaults reps work to linear and everything else to off", () => {
    expect(policyFor(null, null, "reps")).toBe("linear");
    expect(policyFor(null, null, "time")).toBe("off");
    expect(policyFor(null, null, "cardio")).toBe("off");
  });

  it("refuses a policy the mode cannot drive", () => {
    // A rep-based rule has nothing to say about a plank.
    expect(policyFor("greyskull", null, "time")).toBe("off");
    // And cardio has no load to automate at all.
    expect(policyFor("linear", null, "cardio")).toBe("off");
    expect(POLICIES_FOR.cardio).toEqual(["off"]);
  });
});

describe("defaultIncrementKg", () => {
  it("gives lower-body and back lifts the bigger jump", () => {
    expect(defaultIncrementKg("upper legs")).toBe(5);
    expect(defaultIncrementKg("lower legs")).toBe(5);
    expect(defaultIncrementKg("back")).toBe(5);
  });

  it("gives everything else the small jump", () => {
    expect(defaultIncrementKg("chest")).toBe(2.5);
    expect(defaultIncrementKg("upper arms")).toBe(2.5);
    expect(defaultIncrementKg(null)).toBe(2.5);
  });
});

/* ------------------------------------------------------------- baseline */

describe("no history", () => {
  it("says so rather than inventing a number", () => {
    const result = nextPrescription([], LINEAR);
    expect(result.kind).toBe("first");
    expect(result.weightKg).toBeUndefined();
    expect(result.why).toMatch(/baseline/i);
  });

  it("returns off without a reason when the policy is off", () => {
    const result = nextPrescription([], { ...LINEAR, policy: "off" });
    expect(result).toEqual({ policy: "off", kind: "off" });
  });

  it("ignores history logged in a different mode", () => {
    const timed = session("2026-08-01", { mode: "time", sets: 1, durationS: 60 }, [
      { reps: null, durationS: 60 },
    ]);
    expect(nextPrescription([timed], LINEAR).kind).toBe("first");
  });
});

/* --------------------------------------------------------------- linear */

describe("linear", () => {
  const clean = session("2026-08-01", LINEAR, [{}, {}, {}]);

  it("adds one increment when every rep landed", () => {
    const result = nextPrescription([clean], LINEAR);
    expect(result).toMatchObject({ kind: "up", weightKg: 102.5 });
    expect(result.why).toMatch(/2\.5 kg more/);
  });

  it("adds exactly the increment it says it added, off the grid too", () => {
    /*
     * A logged weight is not necessarily a multiple of the increment — a
     * machine stack, a dumbbell, a previous deload, an imported history.
     * Snapping AFTER adding overshoots: 62.5 + 5 snapped to a 5 kg grid is 70,
     * a 7.5 kg jump printed under a line that says "5 kg more".
     */
    for (const [start, bodyPart, increment, expected] of [
      [62.5, "upper legs", 5, 67.5],
      [61.25, "chest", 2.5, 63.75],
      [47.5, "chest", 2.5, 50],
      [100, "chest", 2.5, 102.5],
    ] as const) {
      const plan: PrescriptionInput = {
        mode: "reps",
        sets: 3,
        reps: 5,
        weightKg: start,
        policy: "linear",
        bodyPart,
      };
      const history = [
        session("2026-08-01", plan, [
          { weightKg: start },
          { weightKg: start },
          { weightKg: start },
        ]),
      ];
      const result = nextPrescription(history, plan);
      expect(result.weightKg).toBe(expected);
      // And the reason must name the jump it actually took.
      expect(result.why).toContain(`${increment} kg more`);
    }
  });

  it("uses the entry's own increment when it has one", () => {
    const result = nextPrescription([clean], { ...LINEAR, incrementKg: 1.25 });
    expect(result.weightKg).toBe(101.25);
  });

  it("holds after a single miss, and counts down to the deload", () => {
    const result = nextPrescription(missedRun(LINEAR, 1), LINEAR);
    expect(result).toMatchObject({ kind: "hold", weightKg: 100 });
    expect(result.why).toMatch(/2 of 3 to go/);
  });

  it("still holds at two misses", () => {
    expect(nextPrescription(missedRun(LINEAR, 2), LINEAR).kind).toBe("hold");
  });

  it("deloads on the third", () => {
    const result = nextPrescription(missedRun(LINEAR, 3), LINEAR);
    expect(result.kind).toBe("deload");
    // 100 × 0.9 = 90, already a multiple of 2.5.
    expect(result.weightKg).toBe(90);
    expect(DELOAD_AFTER.linear).toBe(3);
  });

  it("resets the stall count after a good session", () => {
    const history = [...missedRun(LINEAR, 2), session("2026-08-09", LINEAR, [{}, {}, {}])];
    expect(nextPrescription(history, LINEAR).kind).toBe("up");
  });

  it("never advances off a session where a set was left unticked", () => {
    const abandoned = session("2026-08-01", LINEAR, [
      {},
      {},
      { completed: false },
    ]);
    expect(nextPrescription([abandoned], LINEAR).kind).toBe("hold");
  });

  it("never advances off a session that logged fewer sets than prescribed", () => {
    const short = session("2026-08-01", LINEAR, [{}, {}]);
    expect(nextPrescription([short], LINEAR).kind).toBe("hold");
  });
});

/* ------------------------------------------------------------ deloading */

describe("deload rounding", () => {
  const light: PrescriptionInput = {
    ...LINEAR,
    weightKg: 10,
    bodyPart: "upper arms",
  };

  it("lands on a weight you can actually load", () => {
    const history = missedRun({ ...light, weightKg: 47.5 }, 3).map((s) => ({
      ...s,
      sets: s.sets.map((x) => ({ ...x, weightKg: 47.5 })),
    }));
    const result = nextPrescription(history, { ...light, weightKg: 47.5 });
    // 47.5 × 0.9 = 42.75, which is not loadable — snap to 42.5.
    expect(result.weightKg).toBe(42.5);
  });

  it("takes a full step down when 10% would round back to where it started", () => {
    const history = missedRun(light, 3).map((s) => ({
      ...s,
      sets: s.sets.map((x) => ({ ...x, weightKg: 10 })),
    }));
    // 10 × 0.9 = 9, and the nearest 2.5 is 10 — a deload that deloads nothing.
    expect(nextPrescription(history, light).weightKg).toBe(7.5);
  });

  it("never prescribes less than a single step", () => {
    const plan = { ...light, weightKg: 2.5 };
    const history = missedRun(plan, 3).map((s) => ({
      ...s,
      sets: s.sets.map((x) => ({ ...x, weightKg: 2.5 })),
    }));
    expect(nextPrescription(history, plan).weightKg).toBe(2.5);
  });
});

/* ------------------------------------------------------------ greyskull */

describe("greyskull", () => {
  const plan: PrescriptionInput = { ...LINEAR, policy: "greyskull" };

  it("adds one increment for a clean session", () => {
    const clean = session("2026-08-01", plan, [{}, {}, {}]);
    expect(nextPrescription([clean], plan)).toMatchObject({
      kind: "up",
      weightKg: 102.5,
    });
  });

  it("doubles the jump when the final set doubles the target reps", () => {
    const amrap = session("2026-08-01", plan, [{}, {}, { reps: 10 }]);
    const result = nextPrescription([amrap], plan);
    expect(result.weightKg).toBe(105);
    expect(result.why).toMatch(/double jump/i);
  });

  it("does not double on a merely good final set", () => {
    const amrap = session("2026-08-01", plan, [{}, {}, { reps: 9 }]);
    expect(nextPrescription([amrap], plan).weightKg).toBe(102.5);
  });

  it("resets on the very first failure, unlike linear", () => {
    expect(DELOAD_AFTER.greyskull).toBe(1);
    const result = nextPrescription(missedRun(plan, 1), plan);
    expect(result.kind).toBe("deload");
    expect(result.weightKg).toBe(90);
  });
});

/* --------------------------------------------------------------- double */

describe("double progression", () => {
  const plan: PrescriptionInput = {
    mode: "reps",
    sets: 3,
    reps: 10,
    repsMin: 8,
    weightKg: 60,
    policy: "double",
    bodyPart: "chest",
  };
  const at = (reps: number[]) =>
    session("2026-08-01", plan, reps.map((r) => ({ reps: r, weightKg: 60 })));

  it("adds weight and drops back to the bottom of the range at the top", () => {
    const result = nextPrescription([at([10, 10, 10])], plan);
    expect(result).toMatchObject({ kind: "up", weightKg: 62.5, reps: 8 });
  });

  it("does not advance off an intermediate aim it prescribed itself", () => {
    // 8/8/8 in an 8-10 range → hold, "go for 9". The session that follows is
    // logged against a stored target of 9, so judging it against its own
    // target would call 9/9/9 a success and add weight — with the top of the
    // range never actually reached.
    const held = nextPrescription([at([8, 8, 8])], plan);
    expect(held).toMatchObject({ kind: "hold", reps: 9 });

    const loggedAgainstNine = session(
      "2026-08-02",
      { mode: "reps", sets: 3, reps: 9, weightKg: 60 },
      [9, 9, 9].map((r) => ({ reps: r, weightKg: 60 })),
    );
    const next = nextPrescription([loggedAgainstNine], plan);
    expect(next.kind).toBe("hold");
    expect(next.reps).toBe(10);
  });

  it("holds the weight and aims one rep higher than the weakest set", () => {
    const result = nextPrescription([at([10, 9, 8])], plan);
    expect(result).toMatchObject({ kind: "hold", weightKg: 60, reps: 9 });
  });

  it("never aims above the top of the range", () => {
    const result = nextPrescription([at([10, 10, 9])], plan);
    expect(result.reps).toBe(10);
  });

  it("deloads to the bottom of the range after three stalls", () => {
    const history = [at([10, 9, 8]), at([10, 9, 8]), at([10, 9, 8])];
    expect(nextPrescription(history, plan)).toMatchObject({
      kind: "deload",
      weightKg: 55,
      reps: 8,
    });
  });
});

/* ----------------------------------------------------------- bodyweight */

describe("bodyweight", () => {
  const plan: PrescriptionInput = {
    mode: "reps",
    sets: 3,
    reps: 12,
    weightKg: 0,
    policy: "linear",
    bodyPart: "chest",
  };
  const at = (reps: number, sets = 3): LoggedEntry =>
    session(
      "2026-08-01",
      { ...plan, reps },
      Array.from({ length: sets }, () => ({ reps, weightKg: 0 })),
    );

  it("progresses in reps, never in load", () => {
    const result = nextPrescription([at(12)], plan);
    expect(result).toMatchObject({ kind: "up", weightKg: 0, reps: 13 });
  });

  it("holds rather than deloading, because there is nothing to take off", () => {
    const missed = session("2026-08-01", plan, [
      { reps: 12, weightKg: 0 },
      { reps: 12, weightKg: 0 },
      { reps: 8, weightKg: 0 },
    ]);
    const result = nextPrescription([missed, missed, missed], plan);
    expect(result.kind).toBe("hold");
    expect(result.weightKg).toBe(0);
  });

  it("steps in twos for per-side work so both sides get the rep", () => {
    const perSide = { ...plan, perSide: true, reps: 16 };
    expect(nextPrescription([at(16)], perSide).reps).toBe(18);
  });

  it("adds a set instead of a rep at the top of the range", () => {
    const capped = { ...plan, reps: 10, repsMax: 20 };
    const result = nextPrescription([at(20, 3)], capped);
    expect(result).toMatchObject({ kind: "up", sets: 4, reps: 10 });
    expect(result.why).toMatch(/add a set/i);
  });

  it("stops adding sets once that stops being training advice", () => {
    const capped = {
      ...plan,
      reps: 10,
      repsMax: 20,
      sets: MAX_BODYWEIGHT_SETS,
    };
    const result = nextPrescription([at(20, MAX_BODYWEIGHT_SETS)], capped);
    expect(result.kind).toBe("hold");
    expect(result.why).toMatch(/harder variation/i);
  });

  it("goes back on the normal policies once a belt adds load", () => {
    // A dip with 20 kg hanging off it has a weight to progress.
    const belted = session("2026-08-01", { ...plan, weightKg: 20 }, [
      { reps: 12, weightKg: 20 },
      { reps: 12, weightKg: 20 },
      { reps: 12, weightKg: 20 },
    ]);
    const result = nextPrescription([belted], { ...plan, weightKg: 20 });
    expect(result.weightKg).toBe(22.5);
    expect(result.reps).toBeUndefined();
  });
});

/* ----------------------------------------------------------------- time */

describe("timed work", () => {
  const plan: PrescriptionInput = {
    mode: "time",
    sets: 3,
    durationS: 45,
    policy: "time",
  };
  const held = (seconds: number[]) =>
    session(
      "2026-08-01",
      plan,
      seconds.map((s) => ({ reps: null, weightKg: 0, durationS: s })),
    );

  it("adds time when every set went the distance", () => {
    const result = nextPrescription([held([45, 45, 45])], plan);
    expect(result).toMatchObject({ kind: "up", durationS: 50 });
  });

  it("holds after coming up short", () => {
    expect(nextPrescription([held([45, 45, 30])], plan)).toMatchObject({
      kind: "hold",
      durationS: 45,
    });
  });

  it("backs the target off after three short sessions", () => {
    const short = held([45, 45, 30]);
    const result = nextPrescription([short, short, short], plan);
    expect(result.kind).toBe("deload");
    expect(result.durationS).toBe(40);
  });
});

/* -------------------------------------------------------------- cardio */

describe("cardio", () => {
  it("has no automatic progression to apply", () => {
    const result = nextPrescription([], {
      mode: "cardio",
      distanceM: 5000,
      policy: "linear",
    });
    expect(result.kind).toBe("off");
  });
});

/* -------------------------------------------------------------- applying */

describe("applyPrescription", () => {
  it("folds the decided fields into the target, leaving the rest alone", () => {
    const applied = applyPrescription(LINEAR, {
      policy: "linear",
      kind: "up",
      weightKg: 102.5,
    });
    expect(applied).toMatchObject({ weightKg: 102.5, reps: 5, sets: 3 });
  });

  it("changes nothing for a first session or an off policy", () => {
    expect(applyPrescription(LINEAR, { policy: "linear", kind: "first" })).toBe(
      LINEAR,
    );
    expect(applyPrescription(LINEAR, { policy: "off", kind: "off" })).toBe(LINEAR);
  });

  it("carries a set count when a bodyweight policy grew one", () => {
    const applied = applyPrescription(
      { mode: "reps", sets: 3, reps: 20 },
      { policy: "linear", kind: "up", sets: 4, reps: 10, weightKg: 0 },
    );
    expect(applied).toMatchObject({ sets: 4, reps: 10 });
  });
});

/* --------------------------------------------- regressions worth keeping */

describe("a plan with no rep target", () => {
  /** What POST /workouts/[id]/exercises stores: a mode and a set count. */
  const freestyle: PrescriptionInput = {
    mode: "reps",
    sets: 3,
    bodyPart: "chest",
    policy: "linear",
  };
  const clean = (date: string) =>
    session(date, { mode: "reps", sets: 3 }, [{}, {}, {}]);

  it("never deloads a lifter who has not missed anything", () => {
    // Six clean sessions. Before this was fixed, an unjudgeable session
    // counted as a miss, so the third one triggered a deload and the
    // prescribed weight decayed ~10% per session, forever.
    const history = ["01", "02", "03", "04", "05", "06"].map((d) =>
      clean(`2026-08-${d}`),
    );
    for (let i = 1; i <= history.length; i++) {
      const result = nextPrescription(history.slice(0, i), freestyle);
      expect(result.kind).not.toBe("deload");
      expect(result.weightKg ?? 100).toBe(100);
    }
  });

  it("says why the weight is not moving, rather than moving it wrongly", () => {
    const result = nextPrescription([clean("2026-08-01")], freestyle);
    expect(result.kind).toBe("hold");
    expect(result.why).toMatch(/no rep target/i);
  });

  it("still judges the sessions that DO have a target", () => {
    // A mixed history: the freestyle sessions are ignored, the real misses
    // still count toward a deload.
    const missed = (date: string) =>
      session(date, LINEAR, [{ reps: 5 }, { reps: 5 }, { reps: 2 }]);
    const history = [
      clean("2026-08-01"),
      missed("2026-08-02"),
      clean("2026-08-03"),
      missed("2026-08-04"),
      missed("2026-08-05"),
    ];
    expect(nextPrescription(history, LINEAR).kind).toBe("deload");
  });
});

/* ---------------------------------------------- the round trip that matters */

describe("a session judges itself against what it prescribed", () => {
  it("does not rewrite history when the routine is edited afterwards", () => {
    // Logged against a 5-rep target and cleared it.
    const logged = session("2026-08-01", { ...LINEAR, reps: 5 }, [{}, {}, {}]);

    // The routine is later edited to demand 8 reps. The stored target is what
    // that session must still be judged against — otherwise a plan change
    // reads as a month of failures.
    const editedPlan: PrescriptionInput = { ...LINEAR, reps: 8 };
    expect(nextPrescription([logged], editedPlan).kind).toBe("up");
  });

  it("falls back to the current plan for a freestyle session with no target", () => {
    const freestyle: LoggedEntry = {
      date: "2026-08-01",
      target: null,
      sets: [set(), set({ setIndex: 1 }), set({ setIndex: 2 })],
    };
    expect(nextPrescription([freestyle], LINEAR).kind).toBe("up");
  });
});
