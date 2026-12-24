/**
 * recovery.ts — what is still recovering, and what has gone stale.
 *
 * Two curves, both exponential, both deliberately smooth:
 *
 *  · FATIGUE decays on a half-life, so a muscle fades back toward fresh
 *    rather than expiring at a window edge. "Trained 47 hours ago" and
 *    "trained 49 hours ago" should not be different colours because a 48-hour
 *    bucket boundary sits between them.
 *
 *  · STRENGTH is retained in full for a fortnight and then decays to a floor.
 *    You do not lose a squat in a week off, and you never lose all of it.
 *
 * Fatigue saturates: `1 - exp(-stimulus/REF)` maps any session size onto
 * [0, 1), so a brutal session raises the starting level without ever pinning
 * it at 1 and flattening every distinction above it.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
import { MUSCLES, type MuscleSlug, type MuscleWeights } from "./muscles";
import { isWarmup, type LoggedSet } from "./sets";

/* --------------------------------------------------------------- constants */

/** Fatigue halves every 36 hours. */
export const FATIGUE_HALF_LIFE_MS = 36 * 60 * 60 * 1000;

/**
 * A "normal" hard session for one muscle, in intensity-weighted kg. The
 * reference the saturation curve is drawn against — bigger sessions read as
 * more fatiguing, but with diminishing returns rather than linearly.
 */
export const FATIGUE_REF_VOLUME = 2000;

/**
 * How far back to scan. A computational bound, not a semantic cliff: after 30
 * days — twenty half-lives — a session contributes below 1e-6, so stopping
 * there changes no rendered value.
 */
export const FATIGUE_SCAN_MS = 30 * 24 * 60 * 60 * 1000;

/** Assumed load for a bodyweight set, so push-ups are not free. */
export const BODYWEIGHT_REF_LOAD_KG = 75;

/** Tonnage proxy per minute for work logged by time rather than by reps. */
export const TONNAGE_PER_MINUTE = 50;

/** Strength is retained at full value for this long after training. */
export const STRENGTH_FULL_MS = 14 * 24 * 60 * 60 * 1000;

/** After that it halves every four weeks… */
export const STRENGTH_HALF_LIFE_MS = 28 * 24 * 60 * 60 * 1000;

/** …down to this and no further. Detraining is not amnesia. */
export const STRENGTH_FLOOR = 0.5;

/** Exponential decay by half-life. 1 at zero age, 0.5 at one half-life. */
export function halfLifeDecay(ageMs: number, halfLifeMs: number): number {
  if (!Number.isFinite(ageMs) || ageMs <= 0) return 1;
  if (!(halfLifeMs > 0)) return 0;
  return Math.pow(2, -ageMs / halfLifeMs);
}

/* ------------------------------------------------------------------ input */

/**
 * One exercise as it was performed, at a point in time.
 *
 * `muscles` should be the stored snapshot when there is one, so a session
 * keeps the muscle split it was logged with even after the catalogue changes
 * or the exercise is deleted.
 */
export type StimulusEntry = {
  /** When the workout happened, epoch ms. */
  at: number;
  muscles: MuscleWeights;
  sets: readonly LoggedSet[];
};

/**
 * Tonnage-equivalent for one set. Reps work uses weight × reps, with a
 * bodyweight set standing in at a reference load — otherwise thirty pull-ups
 * would register as no stimulus at all. Timed and cardio work converts from
 * duration, since there is no rep count to multiply.
 */
function setStimulus(set: LoggedSet): number {
  const reps = set.reps ?? 0;
  if (reps > 0) {
    const load = (set.weightKg ?? 0) > 0 ? set.weightKg! : BODYWEIGHT_REF_LOAD_KG;
    return load * reps;
  }
  const seconds = set.durationS ?? 0;
  if (seconds > 0) return (seconds / 60) * TONNAGE_PER_MINUTE;
  // A completed set with neither reps nor a duration still happened. Give it
  // one notional set's worth rather than nothing.
  return FATIGUE_REF_VOLUME / 3;
}

/* --------------------------------------------------------------- fatigue */

/**
 * How fatigued each muscle is right now, 0 (fresh) to just under 1.
 *
 * Every completed work set within the scan window contributes its stimulus,
 * decayed by how long ago it was and weighted by how much of that exercise
 * the muscle actually did. Warm-ups contribute nothing — they are prep.
 */
export function fatigueOf(
  entries: readonly StimulusEntry[],
  now: number = Date.now(),
): MuscleWeights {
  const stimulus: Record<string, number> = {};

  for (const entry of entries) {
    const age = now - entry.at;
    if (age < 0 || age > FATIGUE_SCAN_MS) continue;
    const decay = halfLifeDecay(age, FATIGUE_HALF_LIFE_MS);

    let total = 0;
    for (const set of entry.sets) {
      if (!set.completed || isWarmup(set)) continue;
      total += setStimulus(set);
    }
    if (total <= 0) continue;

    for (const [slug, weight] of Object.entries(entry.muscles)) {
      stimulus[slug] = (stimulus[slug] ?? 0) + total * weight * decay;
    }
  }

  const fatigue: MuscleWeights = {};
  for (const slug of MUSCLES) {
    const value = stimulus[slug] ?? 0;
    if (value > 0) {
      fatigue[slug] = 1 - Math.exp(-value / FATIGUE_REF_VOLUME);
    }
  }
  return fatigue;
}

/**
 * Fixed bands for the fatigue map.
 *
 * Absolute on purpose: a relative scale would make the least-tired muscle on
 * screen look recovered even when everything is cooked, which is precisely the
 * moment the map is supposed to be useful.
 */
export const FATIGUE_LEVEL_RULES = [
  { at: 0.15, level: 1 as const },
  { at: 0.4, level: 2 as const },
  { at: 0.65, level: 3 as const },
  { at: 0.85, level: 4 as const },
];

export const FATIGUE_STATE = ["Fresh", "Ready", "Working", "Fatigued", "Cooked"];

/* -------------------------------------------------------------- strength */

/** When each muscle was last given a completed work set. */
export function lastTrained(
  entries: readonly StimulusEntry[],
): Partial<Record<MuscleSlug, number>> {
  const latest: Partial<Record<MuscleSlug, number>> = {};
  for (const entry of entries) {
    const worked = entry.sets.some((set) => set.completed && !isWarmup(set));
    if (!worked) continue;
    for (const slug of Object.keys(entry.muscles) as MuscleSlug[]) {
      if (!latest[slug] || entry.at > latest[slug]!) latest[slug] = entry.at;
    }
  }
  return latest;
}

/** Retained strength for one age: full for a fortnight, then decaying to a floor. */
export function strengthFromAge(ageMs: number): number {
  if (!Number.isFinite(ageMs) || ageMs < 0) return 1;
  if (ageMs <= STRENGTH_FULL_MS) return 1;
  return Math.max(
    STRENGTH_FLOOR,
    halfLifeDecay(ageMs - STRENGTH_FULL_MS, STRENGTH_HALF_LIFE_MS),
  );
}

/**
 * Retained strength per muscle, 0.5–1.
 *
 * A muscle with no history at all is absent rather than 0.5: "never trained"
 * and "trained and let slide" are different states, and only one of them is a
 * warning.
 */
export function strengthOf(
  entries: readonly StimulusEntry[],
  now: number = Date.now(),
): MuscleWeights {
  const latest = lastTrained(entries);
  const strength: MuscleWeights = {};
  for (const slug of MUSCLES) {
    const at = latest[slug];
    if (at == null) continue;
    strength[slug] = strengthFromAge(now - at);
  }
  return strength;
}

/** Whole days since each muscle was last trained. Absent = never. */
export function daysSinceTrained(
  entries: readonly StimulusEntry[],
  now: number = Date.now(),
): Partial<Record<MuscleSlug, number>> {
  const latest = lastTrained(entries);
  const days: Partial<Record<MuscleSlug, number>> = {};
  for (const [slug, at] of Object.entries(latest) as [MuscleSlug, number][]) {
    days[slug] = Math.floor((now - at) / (24 * 60 * 60 * 1000));
  }
  return days;
}

/** Trained muscles that have started to slide, most-decayed first. */
export function detrainedMuscles(
  entries: readonly StimulusEntry[],
  now: number = Date.now(),
): { muscle: MuscleSlug; strength: number; days: number }[] {
  const strength = strengthOf(entries, now);
  const days = daysSinceTrained(entries, now);
  return (Object.entries(strength) as [MuscleSlug, number][])
    .filter(([, value]) => value < 1)
    .map(([muscle, value]) => ({
      muscle,
      strength: value,
      days: days[muscle] ?? 0,
    }))
    .sort((a, b) => a.strength - b.strength);
}
