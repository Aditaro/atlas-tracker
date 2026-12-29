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
