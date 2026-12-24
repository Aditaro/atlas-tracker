/**
 * The Stats page's time window.
 *
 * A fixed 30 days for v1 — kept as its own module so a period picker can be
 * added later (90 days, 12 months, ...) without touching every call site.
 */
import { addDays, type DateString } from "@/lib/dates";

export const STATS_WINDOW_DAYS = 30;
export const STATS_WINDOW_OPTIONS = [7, 30, 90] as const;

export type StatsPeriod = {
  days: number;
  from: DateString;
  to: DateString;
};

/** The last `days` days, inclusive of `today`. */
export function resolveStatsPeriod(
  today: DateString,
  days: number = STATS_WINDOW_DAYS,
): StatsPeriod {
  return { days, from: addDays(today, -(days - 1)), to: today };
}

/** User-controlled, bounded review windows—no surprising arbitrary query cost. */
export function resolveStatsWindow(value: string | undefined): number {
  const parsed = Number(value);
  return STATS_WINDOW_OPTIONS.includes(parsed as (typeof STATS_WINDOW_OPTIONS)[number])
    ? parsed
    : STATS_WINDOW_DAYS;
}

/** The equal-sized period immediately before `period`, for fair comparisons. */
export function previousStatsPeriod(period: StatsPeriod): StatsPeriod {
  const to = addDays(period.from, -1);
  return { days: period.days, from: addDays(to, -(period.days - 1)), to };
}
