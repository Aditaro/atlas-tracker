/**
 * sets.ts — what a set IS, and how to read a session back honestly.
 *
 * The foundation the rest of src/lib/fitness sits on. Three jobs:
 *   1. resolve a set's MODE (how it's logged) and PHASE (whether it counts)
 *   2. read a finished session into a verdict a progression policy can judge
 *   3. build the next session's rows, prefilled from the last one
 *
 * BROWSER-PORTABLE. Nothing here may import the database, Drizzle,
 * `server-only` or a Node built-in — that constraint is what lets the phone
 * compute a target at the gym with no signal. See docs/offline-design.md.
 *
 * Types mirror the columns in src/db/schema/fitness.ts but are declared
 * independently, so a query can hand over a plain object and a queued offline
 * write can hand over the same shape from IndexedDB.
 */

/** How an entry is logged. Mirrors the `set_mode` enum. */
export type SetMode = "reps" | "time" | "cardio";

/** Mirrors the `set_kind` enum. */
export type SetKind = "normal" | "warmup" | "drop" | "failure";

/** Mirrors the `exercise_kind` enum. */
export type ExerciseKind = "strength" | "cardio" | "mobility" | "duration";

/** Mirrors the `progression_policy` enum. */
export type ProgressionPolicy =
  | "off"
  | "linear"
  | "greyskull"
  | "double"
  | "time";

/**
 * Warm-up rows are prep, not the session. Everything downstream — the 1RM
 * estimate, the progression verdict, the fatigue map — reads work rows only.
 * `drop` and `failure` are work: they were performed and they cost something.
 */
export type SetPhase = "warmup" | "work";

/** One logged row. Shape of a `workout_sets` row, minus its keys. */
export type LoggedSet = {
  setIndex: number;
  kind: SetKind;
  reps: number | null;
  weightKg: number | null;
  distanceM: number | null;
  durationS: number | null;
  completed: boolean;
};

/**
 * What a session PRESCRIBED — the shape stored in
 * `workout_exercises.target_json`.
 *
 * Stored rather than derived because it is the one thing that isn't
 * derivable: progression has to judge a past session against the target it
 * was actually given. See the schema comment on `targetJson`.
 */
export type SessionTarget = {
  mode: SetMode;
  /** How many WORK sets were prescribed. */
  sets?: number;
  reps?: number;
  weightKg?: number;
  durationS?: number;
  distanceM?: number;
  /** Reps are logged as a total across both sides; the target steps in twos. */
  perSide?: boolean;
  /** Rep range for `double` progression; `repsMax` also caps bodyweight work. */
  repsMin?: number;
  repsMax?: number;
  incrementKg?: number;
  policy?: ProgressionPolicy;
  /**
   * Why this target is this number, as `nextPrescription()` phrased it.
   *
   * DISPLAY ONLY — nothing reads it to make a decision, and progression
   * ignores it entirely. It is stored with the target because the reason is
   * part of what was prescribed: recomputing it later against today's history
   * would explain a number the session was never actually given.
   */
  why?: string;
};

/** A finished exercise within a workout, as progression needs to see it. */
export type LoggedEntry = {
  /** The calendar day the workout counted for, for ordering and display. */
  date: string;
  sets: LoggedSet[];
  /** Null for freestyle and imported sessions — a legal state. */
  target: SessionTarget | null;
};

/* ------------------------------------------------------- mode and phase */

export function phaseOf(set: Pick<LoggedSet, "kind">): SetPhase {
  return set.kind === "warmup" ? "warmup" : "work";
}

export const isWarmup = (set: Pick<LoggedSet, "kind">): boolean =>
  phaseOf(set) === "warmup";

export const workSetsOf = <T extends Pick<LoggedSet, "kind">>(
  sets: readonly T[],
): T[] => sets.filter((set) => !isWarmup(set));

/**
 * The default mode for an exercise kind.
 *
 * `mobility` maps to `time` because a stretch is held, not repped. A routine
 * entry can override any of this via `routine_exercises.mode` — which is the
 * whole reason that column exists, since `exercises.kind` cannot know that
 * you do your planks weighted or your curls as a timed hold.
 */
export function modeForKind(kind: ExerciseKind): SetMode {
  switch (kind) {
    case "cardio":
      return "cardio";
    case "duration":
    case "mobility":
      return "time";
    default:
      return "reps";
  }
}

/** Explicit entry mode wins; otherwise fall back to the exercise's kind. */
export function resolveMode(
  entryMode: SetMode | null | undefined,
  exerciseKind: ExerciseKind,
): SetMode {
  return entryMode ?? modeForKind(exerciseKind);
}

/**
 * Unilateral work logs the TOTAL across both sides, so a target has to move in
 * twos — otherwise it lands on 9, which no pair of sides can split.
 */
export const repStep = (target: Pick<SessionTarget, "perSide">): number =>
  target.perSide ? 2 : 1;

/** "8 per side" from a logged total of 16. */
export const perSideReps = (totalReps: number): number => totalReps / 2;

/* ---------------------------------------------------- reading a session */

/**
 * The verdict on one finished exercise.
 *
 * `ok` is the only field a policy needs to decide whether to advance, but the
 * rest are what let it decide by HOW much, and what let the UI explain itself.
 */
export type SessionVerdict = {
  mode: SetMode;
  /** Reps (or seconds, in `time` mode) each work set had to reach. */
  goal: number;
  /** Heaviest load across completed work sets. 0 for bodyweight. */
  weightKg: number;
  /** Per-set reps, with a set that was never ticked counting as 0. */
  reps: number[];
  /** Per-set held seconds, same rule. `time` mode. */
  held: number[];
  /** How many work sets were logged — the dimension bodyweight work grows. */
  count: number;
  /** Weakest set. What `double` progression aims to lift. */
  low: number;
  /** The final set — Greyskull's set taken to failure. */
  amrap: number;
  /** Every prescribed work set was performed. Separate from hitting them. */
  enough: boolean;
  /**
   * There was a target to judge this session AGAINST.
   *
   * False for an entry prescribing sets but no reps — a freestyle exercise,
   * or a routine entry with no rep target. Such a session is not evidence
   * either way, and counting it as a miss is how you deload someone who never
   * missed anything.
   */
  judgeable: boolean;
  /**
   * Every prescribed work set was performed and reached its goal.
   *
   * A set ticked with fewer reps is a MISS: you logged what you got. A set
   * never ticked is a MISS: it was not performed. Fewer sets than prescribed
   * is a MISS. So a session that fell apart can never advance the load.
   */
  ok: boolean;
};

/**
 * Reduce one finished entry to what a policy can judge.
 *
 * `fallback` stands in when the entry has no stored target — freestyle
 * sessions, imported history, anything logged before a routine existed.
 * Judging those against nothing would score every one of them as a miss and
 * then greet you with a deload you did not earn.
 */
export function readSession(
  entry: Pick<LoggedEntry, "sets" | "target">,
  fallback?: SessionTarget | null,
): SessionVerdict {
  const target = entry.target ?? fallback ?? { mode: "reps" as SetMode };
  const mode = target.mode ?? "reps";

  // One filtered read beats guarding every consumer below: an unticked warm-up
  // would otherwise drag `low` to zero and poison `ok` forever.
  const sets = workSetsOf(entry.sets);

  /*
   * How many work sets this session was actually asked for.
   *
   * ONLY a target the session stored itself can impose a set count. An entry
   * with no target of its own — imported history, a freestyle session, or
   * anything logged before the routine existed — did what it did, and holding
   * it to today's plan is how you greet someone with "missed reps 20 sessions
   * running, deload" for a routine they only just wrote. Its reps are still
   * judged against the fallback; its set count is not.
   */
  const planned = entry.target?.sets ?? sets.length;
  const enough = sets.length >= planned;

  const completed = sets.filter((set) => set.completed);
  const weightKg = completed.reduce(
    (max, set) => Math.max(max, set.weightKg ?? 0),
    0,
  );

  if (mode === "time") {
    const goal = target.durationS ?? 0;
    const held = sets.map((set) => (set.completed ? (set.durationS ?? 0) : 0));
    return {
      mode,
      goal,
      weightKg,
      reps: [],
      held,
      count: held.length,
      low: held.length ? Math.min(...held) : 0,
      amrap: held.length ? held[held.length - 1] : 0,
      enough,
      judgeable: goal > 0,
      ok: goal > 0 && enough && held.length > 0 && held.every((h) => h >= goal),
    };
  }

  const goal = target.reps ?? 0;
  const reps = sets.map((set) => (set.completed ? (set.reps ?? 0) : 0));
  return {
    mode,
    goal,
    weightKg,
    reps,
    held: [],
    count: reps.length,
    low: reps.length ? Math.min(...reps) : 0,
    amrap: reps.length ? reps[reps.length - 1] : 0,
    enough,
    judgeable: goal > 0,
    ok: goal > 0 && enough && reps.length > 0 && reps.every((r) => r >= goal),
  };
}

/**
 * Every past session for one exercise, oldest first, skipping ones where
 * nothing was actually performed. Entries must already be sorted by date.
 */
export function sessionsFor(
  entries: readonly LoggedEntry[],
  fallback?: SessionTarget | null,
): (SessionVerdict & { date: string })[] {
  return entries
    .filter((entry) =>
      entry.sets.some((set) => set.completed && !isWarmup(set)),
    )
    .map((entry) => ({ date: entry.date, ...readSession(entry, fallback) }));
}

/**
 * How many sessions in a row ended in a miss, counting back from the latest.
 *
 * Sessions with nothing to judge against are SKIPPED — they neither count as
 * a stall nor reset one. Counting them as misses compounds into a deload every
 * three sessions for someone training perfectly well against a plan that
 * simply never named a rep target.
 */
export function stallCount(
  sessions: readonly Pick<SessionVerdict, "ok" | "judgeable">[],
): number {
  let n = 0;
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (sessions[i].judgeable === false) continue;
    if (sessions[i].ok) break;
    n++;
  }
  return n;
}

/* -------------------------------------------------------------- prefill */

/** A row the logger renders, before anything has been ticked. */
export type DraftSet = {
  setIndex: number;
  kind: SetKind;
  reps: number | null;
  weightKg: number | null;
  distanceM: number | null;
  durationS: number | null;
  completed: false;
};

/**
 * Build the rows for a new session, prefilled from the last one.
 *
 * The single biggest "don't make me retype last week" win, and the reason a
 * freestyle session doesn't start with an empty grid.
 *
 * PRECEDENCE MATTERS. The target wins; last session only fills what the target
 * does not specify. `target` here is the output of `applyPrescription()`, so
 * its numbers ARE the progression decision — prefilling last session's weight
 * over the top of a prescribed deload would put 80 kg in the rows while the
 * reason line underneath says "reset to 72.5 kg", and prefilling the set you
 * failed would make your failure the plan.
 *
 * Where the target is silent — a freestyle entry, a set beyond the prescribed
 * count — last session fills in BY POSITION: set 3 seeds from set 3, falling
 * back to the final previous set when the plan has grown since.
 *
 * `previous` should be the completed WORK sets of the last session that did
 * this exercise, in order.
 */
export function buildSets(
  target: SessionTarget,
  previous: readonly LoggedSet[] = [],
): DraftSet[] {
  const count = Math.max(1, target.sets ?? previous.length ?? 1);
  const at = (i: number): LoggedSet | null =>
    previous.length === 0
      ? null
      : (previous[i] ?? previous[previous.length - 1]);

  return Array.from({ length: count }, (_, i) => {
    const prev = at(i);
    const base = {
      setIndex: i,
      kind: "normal" as const,
      reps: null,
      weightKg: null,
      distanceM: null,
      durationS: null,
      completed: false as const,
    };

    if (target.mode === "cardio") {
      return {
        ...base,
        durationS: target.durationS ?? prev?.durationS ?? null,
        distanceM: target.distanceM ?? prev?.distanceM ?? null,
      };
    }
    if (target.mode === "time") {
      // Only carry a previous value over when it came from a timed set —
      // switching an exercise from reps to time must not seed the duration
      // from a rep count.
      const timed = prev && (prev.durationS ?? 0) > 0 ? prev : null;
      return {
        ...base,
        durationS: target.durationS ?? timed?.durationS ?? null,
        weightKg: target.weightKg ?? timed?.weightKg ?? null,
      };
    }
    const usable = prev && (prev.reps ?? 0) > 0 ? prev : null;
    return {
      ...base,
      reps: target.reps ?? usable?.reps ?? null,
      weightKg: target.weightKg ?? usable?.weightKg ?? null,
    };
  });
}

/* ------------------------------------------------------------ summaries */

/** Tonnage: Σ weight × reps over completed work sets. Warm-ups excluded. */
export function volumeOf(sets: readonly LoggedSet[]): number {
  return workSetsOf(sets).reduce(
    (total, set) =>
      set.completed ? total + (set.weightKg ?? 0) * (set.reps ?? 0) : total,
    0,
  );
}

/** Completed work sets — the count the muscle map weighs. */
export function completedWorkSets(sets: readonly LoggedSet[]): number {
  return workSetsOf(sets).filter((set) => set.completed).length;
}
