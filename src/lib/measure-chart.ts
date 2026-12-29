import { addMonths, LOCALE, shortDate, type DateString } from "@/lib/dates";

/** What a measure's chart needs, and what it says. BROWSER-PORTABLE: the server picks the readings, the page reads them out. */
export type Reading = { date: DateString; value: number };
export const RANGES = [
  { key: "month", label: "1 month", months: 1, said: "this month" },
  { key: "quarter", label: "3 months", months: 3, said: "in 3 months" },
  { key: "year", label: "1 year", months: 12, said: "in a year" },
  { key: "all", label: "All", months: null, said: null },
] as const;
export type RangeKey = (typeof RANGES)[number]["key"];

const MOST = 120;

/** At most `max` readings, evenly picked. The first, the last, the highest and the lowest are always among them. */
export function thin<T extends { value: number }>(points: readonly T[], max = MOST): T[] {
  if (points.length <= max) return [...points];
  const keep = new Set<number>();
  let high = 0, low = 0;
  points.forEach((p, i) => { if (p.value > points[high].value) high = i; if (p.value < points[low].value) low = i; });
  const even = Math.max(2, max - 2);
  for (let i = 0; i < even; i++) keep.add(Math.round((i * (points.length - 1)) / (even - 1)));
  keep.add(high).add(low);
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}

/** Oldest first. The shorter runs are only there when `all` had to be thinned and can't show them day by day. */
export type Runs = { all: Reading[]; year?: Reading[]; quarter?: Reading[] };
const since = (points: readonly Reading[], today: DateString, months: number) => { const from = addMonths(today, -months); return points.filter((p) => p.date >= from); };

export function chartRuns(points: readonly Reading[], today: DateString): Runs {
  if (points.length <= MOST) return { all: [...points] };
  return { all: thin(points), year: thin(since(points, today, 12)), quarter: thin(since(points, today, 3)) };
}

export function runFor(runs: Runs, key: RangeKey, today: DateString): Reading[] {
  const months = RANGES.find((r) => r.key === key)!.months;
  if (months === null) return runs.all;
  return since((key === "year" ? runs.year : runs.quarter) ?? runs.all, today, months);
}

/** 70.5 kg, 10,250 steps, and just the number when it has no unit. */
export const measured = (value: number, unit: string | null) => `${value.toLocaleString(LOCALE, { maximumFractionDigits: 4 })}${unit ? ` ${unit}` : ""}`;

/** "down 0.7 kg this month": the first reading of the run against the last. Null when there is only one to go on. */
export function changeIn(run: readonly Reading[], key: RangeKey, unit: string | null, today: DateString): string | null {
  const first = run[0], last = run.at(-1);
  if (!first || !last || run.length < 2) return null;
  const by = Number((last.value - first.value).toFixed(4)), when = RANGES.find((r) => r.key === key)!.said ?? `since ${shortDate(first.date, { relativeTo: today })}`;
  return `${by === 0 ? "no change" : `${by < 0 ? "down" : "up"} ${measured(Math.abs(by), unit)}`} ${when}`;
}

/** Dated things, newest or oldest first as they came, under the month each is in: ["2026-12", [...]]. */
export function byMonth<T extends { date: DateString }>(list: readonly T[]): [string, T[]][] {
  const months = new Map<string, T[]>();
  for (const item of list) { const month = item.date.slice(0, 7); months.set(month, [...(months.get(month) ?? []), item]); }
  return [...months];
}
