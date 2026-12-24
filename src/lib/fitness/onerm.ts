/**
 * onerm.ts — estimated one-rep max.
 *
 * Deliberately knows nothing about exercises. An estimate needs a weight AND a
 * rep count, and only reps-mode sets carry both, so cardio and timed sets drop
 * out of every scan here on their own — there is no exercise-type check to
 * keep in step with the catalogue.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
import { isWarmup, type LoggedEntry, type LoggedSet } from "./sets";

/**
 * Above this many reps an estimate says more about work capacity than about
 * maximal strength, and the three formulas disagree by double digits.
 * Refusing to answer beats printing a fantasy.
 */
export const REP_CAP = 12;

export type Formula = "epley" | "brzycki" | "lombardi";

/** The usual submaximal-load estimators. They agree closely at low reps. */
export const FORMULAS: Record<Formula, (w: number, r: number) => number> = {
  /** Epley 1985 */
  epley: (w, r) => w * (1 + r / 30),
  /** Brzycki 1993 — undefined at r ≥ 37, far above REP_CAP */
  brzycki: (w, r) => (w * 36) / (37 - r),
  /** Lombardi 1989 */
  lombardi: (w, r) => w * Math.pow(r, 0.1),
};

/** Epley is the one most lifters have seen. */
export const DEFAULT_FORMULA: Formula = "epley";

/**
 * Estimate a 1RM from a single set, in kg to one decimal.
 *
 * Returns null for anything it cannot honestly answer: no load, no reps,
 * non-finite input, or more reps than REP_CAP. A single rep is not an
 * estimate — it is the measurement — and comes back unchanged.
 */
export function estimate1RM(
  weightKg: number | null | undefined,
  reps: number | null | undefined,
  formula: Formula = DEFAULT_FORMULA,
): number | null {
  const w = Number(weightKg);
  const r = Number(reps);
  if (!Number.isFinite(w) || !Number.isFinite(r)) return null;
  if (w <= 0 || r < 1) return null;
  if (r > REP_CAP) return null;

  const estimate =
    r === 1 ? w : (FORMULAS[formula] ?? FORMULAS[DEFAULT_FORMULA])(w, Math.round(r));
  if (!Number.isFinite(estimate) || estimate <= 0) return null;
  return Math.round(estimate * 10) / 10;
}

/** An estimate, plus the set it came from. */
export type Estimate = { estimateKg: number; weightKg: number; reps: number };

/**
 * The best estimate among one entry's completed work sets.
 *
 * The source is reported alongside because "142.5 kg from 100×10" is a very
 * different claim from "142.5 kg from 140×1", and a number you can't trace
 * is one you stop trusting.
 */
export function bestSetOf(
  sets: readonly LoggedSet[],
  formula: Formula = DEFAULT_FORMULA,
): Estimate | null {
  let best: Estimate | null = null;
  for (const s of sets) {
    if (!s.completed || isWarmup(s)) continue;
    const estimateKg = estimate1RM(s.weightKg, s.reps, formula);
    if (estimateKg === null) continue;
    if (!best || estimateKg > best.estimateKg) {
      best = {
        estimateKg,
        weightKg: Number(s.weightKg),
        reps: Math.round(Number(s.reps)),
      };
    }
  }
  return best;
}

export type EstimatePoint = Estimate & { date: string };

/**
 * One point per session that produced an estimate — the trend curve.
 * `entries` must be in chronological order.
 */
export function estimateSeries(
  entries: readonly LoggedEntry[],
  formula: Formula = DEFAULT_FORMULA,
): EstimatePoint[] {
  const points: EstimatePoint[] = [];
  for (const entry of entries) {
    const best = bestSetOf(entry.sets, formula);
    if (best) points.push({ date: entry.date, ...best });
  }
  return points;
}

/** All-time best estimate, with the set and date behind it. */
export function best1RM(
  entries: readonly LoggedEntry[],
  formula: Formula = DEFAULT_FORMULA,
): EstimatePoint | null {
  let best: EstimatePoint | null = null;
  for (const point of estimateSeries(entries, formula)) {
    if (!best || point.estimateKg > best.estimateKg) best = point;
  }
  return best;
}

/**
 * Did this entry beat every estimate before it?
 *
 * `history` must NOT contain the entry being judged — this runs at the finish
 * screen, against what came before.
 */
export function isEstimateRecord(
  history: readonly LoggedEntry[],
  sets: readonly LoggedSet[],
  formula: Formula = DEFAULT_FORMULA,
): (Estimate & { previousKg: number }) | null {
  const now = bestSetOf(sets, formula);
  if (!now) return null;
  const previous = best1RM(history, formula);
  if (previous && now.estimateKg <= previous.estimateKg) return null;
  return { ...now, previousKg: previous?.estimateKg ?? 0 };
}

/**
 * The load you'd expect to move for `reps`, given a 1RM. The inverse of
 * `estimate1RM` — what the "what should I try for a set of 5?" calculator asks.
 */
export function loadForReps(
  oneRepMaxKg: number,
  reps: number,
  formula: Formula = DEFAULT_FORMULA,
): number | null {
  if (!Number.isFinite(oneRepMaxKg) || oneRepMaxKg <= 0) return null;
  if (!Number.isFinite(reps) || reps < 1 || reps > REP_CAP) return null;
  const r = Math.round(reps);
  if (r === 1) return Math.round(oneRepMaxKg * 10) / 10;
  // Every formula is w × f(r), so dividing by f(r) inverts it.
  const factor = (FORMULAS[formula] ?? FORMULAS[DEFAULT_FORMULA])(1, r);
  if (!Number.isFinite(factor) || factor <= 0) return null;
  return Math.round((oneRepMaxKg / factor) * 10) / 10;
}
