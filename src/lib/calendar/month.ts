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
  endOfMonth,
  endOfWeek,
  startOfMonth,
  startOfWeek,
  type DateString,
} from "@/lib/dates";
import { FAMILY_ORDER, type FamilyKey } from "@/config/modules";
import type { CalendarEntry } from "@/lib/queries/calendar";
import type { PlannedItem } from "@/lib/queries/planned";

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

export type DayParts = { date: DateString; birthdays: PlannedItem[]; plan: PlannedItem[]; events: CalendarEntry[]; others: CalendarEntry[] };

/** One day sorted out: its events, what was planned for it, and whatever else was logged. */
export function partsOf(date: DateString, entries: CalendarEntry[], planned: PlannedItem[]): DayParts {
  // By the clock first, then what's still to do, then what's done.
  const plan = planned.filter((p) => p.part === "plan").sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99") || Number(a.state === "done") - Number(b.state === "done"));
  const shown = new Set(plan.map((p) => p.key));
  return {
    date, plan,
    birthdays: planned.filter((p) => p.part === "event"),
    events: entries.filter((e) => e.source === "event"),
    // A ticked habit is already in the plan with its tick; don't say it twice.
    others: entries.filter((e) => e.source !== "event" && !shown.has(e.source === "habit_log" ? `habit:${e.parentId}` : e.source === "challenge_day" ? `challenge:${e.parentId}` : `${e.source}:${e.sourceId}`)),
  };
}

/**
 * The areas a day is marked with, always in the same order, so a mark can be read down a column.
 * A habit still to do every day would mark them all, so those count once they're done.
 */
export function marksOf(day: DayParts): FamilyKey[] {
  const has = new Set([...day.events, ...day.birthdays, ...day.others, ...day.plan.filter((p) => p.state === "done" || p.family !== "habits")].map((i) => i.family));
  return FAMILY_ORDER.filter((family) => has.has(family));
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
