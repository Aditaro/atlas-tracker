/**
 * effort.ts — one internal scale, both display scales.
 *
 * A set carries an effort rating in either RIR (reps in reserve) or RPE, and
 * is NEVER rewritten: switching the setting changes what new sets ask for and
 * nothing else. For a chart that is a problem — a history mixing the two (your
 * own logs in RIR, an import in RPE) would draw two half-empty series. So
 * everything aggregates in RIR and converts back only for display.
 *
 * RIR is the internal unit because it has a real zero — a set taken to
 * failure — where RPE's floor of 6 is only a convention about which sets are
 * worth rating. RPE 8 == RIR 2.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
import { isWarmup, type LoggedSet } from "./sets";

/** Mirrors the `effort_scale` enum. */
export type EffortScale = "rir" | "rpe";

export const SCALE_NAME: Record<EffortScale, string> = {
  rir: "RIR",
  rpe: "RPE",
};

export const SCALE_DESC: Record<EffortScale, string> = {
  rir: "Reps left in the tank. 0 is failure.",
  rpe: "How hard it felt, 6–10. 10 is failure.",
};

/**
 * At or below this, a set is close enough to failure to be the kind that
 * drives adaptation. Three rather than two: the line is a convention, and
 * drawn one rep generously it still separates working sets from warm-ups.
 */
export const HARD_RIR = 3;

/**
 * Below this many rated sets an average is noise. "RIR 1.0" off a single set
 * reads like a finding when it is one tap, so callers show a dash instead.
 */
export const MIN_RATED = 5;

/** The effort columns of a `workout_sets` row. */
export type RatedSet = {
  rpe: number | null;
  effortScale: EffortScale | null;
};

/**
 * A set's effort in RIR, or null when it was never rated.
 *
 * Zero is a rating — a set taken to failure — not "empty", so the check is
 * against null rather than falsiness.
 *
 * A row with a value but no scale is RPE: that is what every set written
 * before the scale column existed is, and the column was called `rpe`.
 */
export function rirOf(set: RatedSet | null | undefined): number | null {
  if (!set || set.rpe == null) return null;
  return set.effortScale === "rir" ? set.rpe : 10 - set.rpe;
}

/** RIR back out to whichever scale is being displayed. */
export const toScale = (scale: EffortScale, rir: number): number =>
  scale === "rir" ? rir : 10 - rir;

/** True when the set was taken close enough to failure to count as hard. */
export function isHardSet(set: RatedSet): boolean {
  const rir = rirOf(set);
  return rir != null && rir <= HARD_RIR;
}

/**
 * A stored rating, shown in whichever scale is currently on screen.
 *
 * Never re-label — CONVERT. A set logged as RPE 8 means two reps left in the
 * tank; printing that 8 under an "RIR" header, and writing it back as RIR 8 on
 * the next tick, turns a near-maximal set into an easy one without anyone
 * touching it. `isHardSet` flips, and the history quietly changes meaning.
 *
 * Returns null for an unrated set, which is not the same as a zero.
 */
export function displayEffort(
  set: RatedSet | null | undefined,
  scale: EffortScale,
): number | null {
  const rir = rirOf(set);
  return rir == null ? null : toScale(scale, rir);
}

/* ----------------------------------------------------------- aggregation */

/** Mean RIR across rated work sets, or null when too few to mean anything. */
export function averageRir(
  sets: readonly (RatedSet & Pick<LoggedSet, "kind" | "completed">)[],
  minimum = MIN_RATED,
): number | null {
  const rated = sets
    .filter((set) => set.completed && !isWarmup(set))
    .map(rirOf)
    .filter((rir): rir is number => rir != null);

  if (rated.length < minimum) return null;
  const mean = rated.reduce((total, rir) => total + rir, 0) / rated.length;
  return Math.round(mean * 10) / 10;
}

export type EffortSummary = {
  /** Rated work sets in the window. */
  rated: number;
  /** How many of those were at or under HARD_RIR. */
  hard: number;
  /** Mean RIR, or null below `minimum` ratings. */
  averageRir: number | null;
  /** Share of rated sets that were hard, 0–1. Null when nothing was rated. */
  hardShare: number | null;
};

/**
 * How hard a block of training actually was.
 *
 * `hardShare` is the number worth reading: a muscle can lead on volume and
 * still never be trained near failure, and the two questions have different
 * answers.
 */
export function effortSummary(
  sets: readonly (RatedSet & Pick<LoggedSet, "kind" | "completed">)[],
  minimum = MIN_RATED,
): EffortSummary {
  const work = sets.filter((set) => set.completed && !isWarmup(set));
  const rated = work.filter((set) => rirOf(set) != null);
  const hard = rated.filter(isHardSet).length;

  return {
    rated: rated.length,
    hard,
    averageRir: averageRir(sets, minimum),
    hardShare: rated.length ? hard / rated.length : null,
  };
}

/** Has this user ever rated anything? Decides whether to show the column. */
export const hasAnyEffort = (sets: readonly RatedSet[]): boolean =>
  sets.some((set) => rirOf(set) != null);

/**
 * Step a rating up or down within its scale's bounds.
 *
 * RIR is open-ended upward in principle, but a rating above 5 is "I could have
 * done a lot more", which is one bucket, not five. RPE is conventionally
 * 6–10 — below that the set was not worth rating.
 */
export const SCALE_BOUNDS: Record<EffortScale, { min: number; max: number }> = {
  rir: { min: 0, max: 5 },
  rpe: { min: 6, max: 10 },
};

export function stepEffort(
  scale: EffortScale,
  current: number | null,
  direction: 1 | -1,
): number {
  const { min, max } = SCALE_BOUNDS[scale];
  if (current == null) return direction > 0 ? min : max;
  return Math.min(max, Math.max(min, current + direction));
}
