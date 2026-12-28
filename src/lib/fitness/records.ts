/**
 * records.ts — did this session beat anything?
 *
 * Run at the finish screen, against the history that does NOT yet contain the
 * session being judged. Like everything else here it is a pure function of the
 * log: `personal_records` is a convenience index over history, not the truth,
 * and can be recomputed from `workout_sets` at any time.
 *
 * Warm-ups and unticked sets never set a record — they are excluded before any
 * comparison, by `workSetsOf` and the `completed` check.
 *
 * BROWSER-PORTABLE — see the header of sets.ts.
 */
import { isEstimateRecord, type Formula, DEFAULT_FORMULA } from "./onerm";
import {
  volumeOf,
  workSetsOf,
  type LoggedEntry,
  type LoggedSet,
} from "./sets";

/** Mirrors the `personal_record_kind` enum. */
export type RecordKind =
  | "1rm"
  | "max_weight"
  | "max_reps"
  | "max_volume"
  | "best_pace";

export type RecordHit = {
  kind: RecordKind;
  /** The new value, in the kind's own unit (kg, reps, kg of volume, s/km). */
  value: number;
  /** What it beat. 0 when there was nothing before. */
  previous: number;
  /** The set that did it, where one set is responsible. */
  setIndex?: number;
};

/**
 * Pace in seconds per kilometre — the one measure where SMALLER is better.
 *
 * Returns null for a set that cannot produce one, which is most of them: you
 * need both a distance and a duration.
 */
export function paceOf(set: LoggedSet): number | null {
  const metres = set.distanceM ?? 0;
  const seconds = set.durationS ?? 0;
  if (metres <= 0 || seconds <= 0) return null;
  return (seconds / metres) * 1000;
}

/** The heaviest completed work set, and which one it was. */
function heaviest(sets: readonly LoggedSet[]) {
  let best: { value: number; setIndex: number } | null = null;
  for (const set of workSetsOf(sets)) {
    const weight = set.weightKg ?? 0;
    if (!set.completed || weight <= 0) continue;
    if (!best || weight > best.value) best = { value: weight, setIndex: set.setIndex };
  }
  return best;
}

/** The most reps in a single completed work set. */
function mostReps(sets: readonly LoggedSet[]) {
  let best: { value: number; setIndex: number } | null = null;
  for (const set of workSetsOf(sets)) {
    const reps = set.reps ?? 0;
    if (!set.completed || reps <= 0) continue;
    if (!best || reps > best.value) best = { value: reps, setIndex: set.setIndex };
  }
  return best;
}

/** The fastest pace in a single completed work set. Smaller is better. */
function fastest(sets: readonly LoggedSet[]) {
  let best: { value: number; setIndex: number } | null = null;
  for (const set of workSetsOf(sets)) {
    if (!set.completed) continue;
    const pace = paceOf(set);
    if (pace == null) continue;
    if (!best || pace < best.value) best = { value: pace, setIndex: set.setIndex };
  }
  return best;
}

/**
 * Every record this session set for one exercise.
 *
 * `history` must be every PRIOR session of the exercise, and must not include
 * the one in `sets`. An empty history means everything measurable is a record
 * from zero — which is correct, and what makes a first session feel like one.
 *
 * A tie is NOT a record. Matching your best is not beating it, and a screen
 * that congratulates you for repeating last week stops meaning anything.
 */
export function recordsFor(
  history: readonly LoggedEntry[],
  sets: readonly LoggedSet[],
  formula: Formula = DEFAULT_FORMULA,
): RecordHit[] {
  const hits: RecordHit[] = [];

  const estimate = isEstimateRecord(history, sets, formula);
  if (estimate) {
    hits.push({
      kind: "1rm",
      value: estimate.estimateKg,
      previous: estimate.previousKg,
    });
  }

  const priorSets = history.flatMap((entry) => entry.sets);

  const nowHeaviest = heaviest(sets);
  const wasHeaviest = heaviest(priorSets);
  if (nowHeaviest && (!wasHeaviest || nowHeaviest.value > wasHeaviest.value)) {
    hits.push({
      kind: "max_weight",
      value: nowHeaviest.value,
      previous: wasHeaviest?.value ?? 0,
      setIndex: nowHeaviest.setIndex,
    });
  }

  const nowReps = mostReps(sets);
  const wasReps = mostReps(priorSets);
  if (nowReps && (!wasReps || nowReps.value > wasReps.value)) {
    hits.push({
      kind: "max_reps",
      value: nowReps.value,
      previous: wasReps?.value ?? 0,
      setIndex: nowReps.setIndex,
    });
  }

  // Session volume, not set volume — "most work done in one session".
  const nowVolume = volumeOf(sets);
  const wasVolume = history.reduce(
    (max, entry) => Math.max(max, volumeOf(entry.sets)),
    0,
  );
  if (nowVolume > 0 && nowVolume > wasVolume) {
    hits.push({ kind: "max_volume", value: nowVolume, previous: wasVolume });
  }

  const nowPace = fastest(sets);
  const wasPace = fastest(priorSets);
  // The inverted comparison. Getting this backwards silently awards a PR for
  // every slow run, which is the kind of bug nobody reports and everybody
  // stops trusting the number over.
  if (nowPace && (!wasPace || nowPace.value < wasPace.value)) {
    hits.push({
      kind: "best_pace",
      value: nowPace.value,
      previous: wasPace?.value ?? 0,
      setIndex: nowPace.setIndex,
    });
  }

  return hits;
}

type Kept = { kind: RecordKind; value: number };

/**
 * One exercise's records once a session is deleted. `history` is what is left and `rows` what is on file. A row no
 * remaining session reached is `stale`; where one goes, the best that is left takes its place unless a row already has it.
 */
export function recordsAfterDelete<Row extends Kept>(history: readonly LoggedEntry[], rows: readonly Row[]): { stale: Row[]; restore: (Kept & { date: string })[] } {
  const left = history.flatMap((entry) => recordsFor([], entry.sets).map(({ kind, value }) => ({ kind, value, date: entry.date })));
  // Stored to three decimals, so never compared exactly.
  const same = (a: Kept, b: Kept) => a.kind === b.kind && Math.abs(a.value - b.value) < 0.002;
  const beats = (a: Kept, b: Kept) => (a.kind === "best_pace" ? a.value < b.value : a.value > b.value);

  const stale = rows.filter((row) => !left.some((l) => same(l, row)));
  const kept = rows.filter((row) => !stale.includes(row));
  const restore = [...new Set(stale.map((row) => row.kind))].flatMap((kind) => {
    const best = left.filter((l) => l.kind === kind).sort((a, b) => (beats(a, b) ? -1 : beats(b, a) ? 1 : 0))[0];
    return best && !kept.some((k) => k.kind === kind && (same(k, best) || beats(k, best))) ? [best] : [];
  });
  return { stale, restore };
}
