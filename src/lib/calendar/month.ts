/**
 * month.ts — turning a month and a pile of dated items into a grid.
 *
 * The calendar is the one screen that reads every module at once, so all of
 * the shaping happens here, in pure functions, rather than inside a component
 * that also has to worry about taps and colours.
 *
 * BROWSER-PORTABLE — no db, no drizzle, no node builtins.
 */
import {
  eachDay,
  endOfMonth,
  endOfWeek,
  startOfMonth,
  startOfWeek,
  type DateString,
} from "@/lib/dates";
import type { FamilyKey } from "@/config/modules";

export type GridDay = {
  date: DateString;
  /** False for the days either side that only exist to square the grid. */
  inMonth: boolean;
};

/**
 * Whole weeks covering a month, Monday-start.
 *
 * The leading and trailing days are included rather than left blank. A blank
 * cell for the 31st of last month is a cell you can still see an entry sitting
 * near, and being unable to tap it is worse than showing it greyed.
 */
export function monthGrid(
  month: DateString,
  { weekStartsOn = 1 }: { weekStartsOn?: number } = {},
): GridDay[][] {
  const first = startOfMonth(month);
  const last = endOfMonth(month);
  const from = startOfWeek(first, weekStartsOn);
  const to = endOfWeek(last, weekStartsOn);

  const days = eachDay(from, to).map((date) => ({
    date,
    inMonth: date >= first && date <= last,
  }));

  const weeks: GridDay[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

/** Weekday initials in the grid's own order, for the header row. */
export function weekdayInitials(weekStartsOn = 1): string[] {
  const all = ["S", "M", "T", "W", "T", "F", "S"];
  return Array.from({ length: 7 }, (_, i) => all[(weekStartsOn + i) % 7]);
}

export type DatedItem = { date: DateString };

/** Items keyed by day, so a grid cell is a map lookup rather than a scan. */
export function byDate<T extends DatedItem>(
  items: readonly T[],
): Map<DateString, T[]> {
  const map = new Map<DateString, T[]>();
  for (const item of items) {
    const bucket = map.get(item.date);
    if (bucket) bucket.push(item);
    else map.set(item.date, [item]);
  }
  return map;
}

export type FamilyCount = { family: FamilyKey; count: number };

/**
 * How many items each family contributed to a day, in a fixed family order.
 *
 * Fixed order matters: a dot that moves position depending on what else
 * happened that day is a dot you cannot read down a column. Money is always
 * third whether or not Body and Mind have anything.
 */
export function familyCounts<T extends { family: FamilyKey }>(
  items: readonly T[],
  order: readonly FamilyKey[],
): FamilyCount[] {
  const counts = new Map<FamilyKey, number>();
  for (const item of items) {
    counts.set(item.family, (counts.get(item.family) ?? 0) + 1);
  }
  return order
    .filter((family) => counts.has(family))
    .map((family) => ({ family, count: counts.get(family)! }));
}

/**
 * The window a month view must load: the grid's first day to its last.
 *
 * Querying the month alone leaves the leading and trailing cells empty, and an
 * empty 31st of last month reads as "nothing happened" rather than "not
 * loaded" — the kind of wrong that never gets reported because it looks fine.
 */
export function gridRange(
  month: DateString,
  { weekStartsOn = 1 }: { weekStartsOn?: number } = {},
): { from: DateString; to: DateString } {
  return {
    from: startOfWeek(startOfMonth(month), weekStartsOn),
    to: endOfWeek(endOfMonth(month), weekStartsOn),
  };
}

/**
 * Tidy a `value` string coming out of the union view.
 *
 * The view casts `numeric` columns to text, so a body weight arrives as
 * "79.0000" and a portion as "215.00 g". Trailing zeros are an artefact of the
 * column's scale, not something anybody wrote down, and printed as-is they
 * make every row look like an instrument reading.
 *
 * Only the leading number is touched; the unit that may follow it is left
 * exactly as it came.
 */
export function formatValue(value: string): string {
  return value.replace(/^(-?\d+)(?:\.(\d*?))?0*(?=\s|$)/, (_match, whole, fraction) =>
    fraction ? `${whole}.${fraction}` : whole,
  );
}
