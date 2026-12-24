import {
  compareDates,
  dayOfWeek,
  endOfMonth,
  endOfWeek,
  diffDays,
  startOfMonth,
  addDays,
  startOfWeek,
  type DateString,
} from "./dates";
import type { SourcePoint } from "./goals";

type GoalCadence = "weekly" | "monthly";

/** Cadence needs a source that is naturally per-period: counted or summed habits, finished tasks or workouts. */
export function supportsCadence(sourceType: string, aggregation: string): boolean {
  if (sourceType === "task" || sourceType === "workout") return aggregation === "count";
  return (sourceType === "habit" || sourceType === "hobby") && (aggregation === "count" || aggregation === "sum");
}

/** The inclusive calendar window (week starts Monday) containing `today`. */
export function periodRange(cadence: GoalCadence, today: DateString) {
  return cadence === "weekly"
    ? { from: startOfWeek(today, 1), to: endOfWeek(today, 1) }
    : { from: startOfMonth(today), to: endOfMonth(today) };
}

export type CadenceProgress = {
  from: DateString;
  to: DateString;
  current: number;
  target: number;
  /** 0..1, clamped. */
  pct: number;
  met: boolean;
  remaining: number;
  /** Days left in the period including today. */
  daysLeft: number;
};

/**
 * This period's value against the per-period target, derived from the same
 * dated points the overall goal uses. Future-dated points are ignored.
 */
export function cadenceProgress(
  input: {
    cadence: GoalCadence;
    target: number;
    aggregation: "count" | "sum";
    points: readonly SourcePoint[];
    today: DateString;
  },
): CadenceProgress {
  const { from, to } = periodRange(input.cadence, input.today);
  const inPeriod = input.points.filter(
    (p) => compareDates(p.date, from) >= 0 && compareDates(p.date, to) <= 0 && compareDates(p.date, input.today) <= 0,
  );
  const current =
    input.aggregation === "count"
      ? inPeriod.filter((p) => p.done !== false).length
      : inPeriod.reduce((sum, p) => sum + (typeof p.value === "number" ? p.value : 1), 0);
  const target = input.target;
  return {
    from,
    to,
    current,
    target,
    pct: target > 0 ? Math.min(1, current / target) : 0,
    met: current >= target,
    remaining: Math.max(0, target - current),
    daysLeft: diffDays(to, input.today) + 1,
  };
}

/** Check-ins are keyed by the Monday of the week they reflect on. */
export function checkinWeekStart(date: DateString): DateString {
  return startOfWeek(date, 1);
}

/** A check-in may cover this week or an earlier one, never a future week. */
export function isValidCheckinWeek(weekStart: DateString, today: DateString): boolean {
  return dayOfWeek(weekStart) === 1 && compareDates(weekStart, startOfWeek(today, 1)) <= 0;
}

type CheckinPoint = { weekStart: DateString; confidence: number };

export type CheckinSummary = {
  count: number;
  /** Mean confidence rounded to one decimal, or null with no check-ins. */
  averageConfidence: number | null;
  /** Last confidence minus first, or null with fewer than two check-ins. */
  change: number | null;
};

export function summarizeCheckins(checkins: readonly CheckinPoint[]): CheckinSummary {
  if (checkins.length === 0) return { count: 0, averageConfidence: null, change: null };
  const sorted = [...checkins].sort((a, b) => compareDates(a.weekStart, b.weekStart));
  const mean = sorted.reduce((sum, c) => sum + c.confidence, 0) / sorted.length;
  return {
    count: sorted.length,
    averageConfidence: Math.round(mean * 10) / 10,
    change: sorted.length < 2 ? null : sorted[sorted.length - 1].confidence - sorted[0].confidence,
  };
}

/** Milestone state relative to today, for display and look-back. */
export function milestoneStatus(
  milestone: { dueOn: DateString; doneOn: DateString | null },
  today: DateString,
): "done" | "overdue" | "upcoming" {
  if (milestone.doneOn) return "done";
  return compareDates(milestone.dueOn, today) < 0 ? "overdue" : "upcoming";
}

/** Month param like "2026-11"; anything else is rejected. */
export function parseMonthParam(value: string | undefined): DateString | null {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return `${value}-01`;
}

/**
 * How a cadence goal did across one month: monthly goals are one period; weekly
 * goals count each Monday-start week whose Monday falls in the month and has
 * begun by `today`. A still-running period is flagged so it isn't read as a miss.
 */
export function monthCadenceResult(input: {
  cadence: GoalCadence;
  target: number;
  aggregation: "count" | "sum";
  points: readonly SourcePoint[];
  monthStart: DateString;
  today: DateString;
}): { met: number; total: number; current: number; inProgress: boolean } {
  const { monthStart, today } = input;
  const monthEnd = endOfMonth(monthStart);
  const run = (day: DateString) => cadenceProgress({ ...input, today: day });
  if (input.cadence === "monthly") {
    if (compareDates(monthStart, today) > 0) return { met: 0, total: 0, current: 0, inProgress: false };
    const p = run(compareDates(monthEnd, today) < 0 ? monthEnd : today);
    return { met: p.met ? 1 : 0, total: 1, current: p.current, inProgress: compareDates(monthEnd, today) >= 0 };
  }
  let met = 0;
  let total = 0;
  let current = 0;
  let inProgress = false;
  let monday = startOfWeek(monthStart, 1);
  if (compareDates(monday, monthStart) < 0) monday = addDays(monday, 7);
  for (; compareDates(monday, monthEnd) <= 0 && compareDates(monday, today) <= 0; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);
    const running = compareDates(sunday, today) >= 0;
    const p = run(running ? today : sunday);
    if (running) { inProgress = true; current = p.current; }
    if (running && !p.met) continue; // not over and not yet met: neither hit nor miss
    total += 1;
    if (p.met) met += 1;
  }
  return { met, total, current, inProgress };
}
