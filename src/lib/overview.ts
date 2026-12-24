import { addDays, addMonths, endOfMonth, endOfWeek, startOfMonth, startOfWeek, type DateString } from "./dates";

export type Period = { kind: "week" | "month"; from: DateString; to: DateString; prev: DateString; next: DateString };

/** The Monday-start week or calendar month containing `anchor`, with anchors for stepping to its neighbours. */
export function periodFor(kind: "week" | "month", anchor: DateString): Period {
  return kind === "week"
    ? { kind, from: startOfWeek(anchor, 1), to: endOfWeek(anchor, 1), prev: addDays(anchor, -7), next: addDays(anchor, 7) }
    : { kind, from: startOfMonth(anchor), to: endOfMonth(anchor), prev: addMonths(startOfMonth(anchor), -1), next: addMonths(startOfMonth(anchor), 1) };
}

type MoodSplit = { withAvg: number; withoutAvg: number; withDays: number; withoutDays: number };

/**
 * Average mood on days with an activity vs days without it, over days that have
 * a mood. Null unless BOTH sides have at least `min` days: a gap built on one or
 * two days is noise, and this is correlation, never a cause.
 */
export function moodSplit(mood: ReadonlyMap<DateString, number>, activeDays: ReadonlySet<DateString>, min = 3): MoodSplit | null {
  const a: number[] = [];
  const b: number[] = [];
  for (const [day, m] of mood) (activeDays.has(day) ? a : b).push(m);
  if (a.length < min || b.length < min) return null;
  const avg = (xs: number[]) => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10;
  return { withAvg: avg(a), withoutAvg: avg(b), withDays: a.length, withoutDays: b.length };
}

/** Counts of items grouped by a key, largest first (ties alphabetical), blanks dropped. */
export function tally(values: readonly (string | null | undefined)[]): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    const k = v?.trim().toLowerCase();
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => ({ key, count })).sort((x, y) => y.count - x.count || x.key.localeCompare(y.key));
}
