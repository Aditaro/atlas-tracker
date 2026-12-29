/**
 * Habit streaks, completion rate, and the heatmap day list.
 *
 * Derived, never stored (guiding principle #3): backfilling a day must change
 * the streak, which a stored counter can't do.
 *
 * Two rules drive everything here:
 *   - a day that isn't scheduled can never break a streak, and never counts
 *     towards the completion rate;
 *   - today is not a miss until it is over. If today is scheduled and not yet
 *     logged the streak is still alive, it just hasn't grown yet.
 *
 * All dates are 'YYYY-MM-DD' in the user's local timezone and are handled as
 * strings throughout (see ./dates) — never `new Date(str)`, which shifts the
 * day for every user west of UTC.
 */
import {
  type DateString,
  addDays,
  compareDates,
  dayOfWeek,
  diffDays,
  eachDay,
  isAfter,
  isBefore,
  maxDate,
  minDate,
  startOfWeek,
  todayLocal,
} from "./dates";

/** Every day. */
export type DailySchedule = { kind: "daily" };

/** Specific weekdays. 0 = Sunday … 6 = Saturday. */
export type WeekdaysSchedule = { kind: "weekdays"; weekdays: readonly number[] };

/**
 * N days per week, user's choice which.
 * `weekStartsOn`: 0 = Sunday, 1 = Monday (default).
 */
export type TimesPerWeekSchedule = {
  kind: "times_per_week";
  timesPerWeek: number;
  weekStartsOn?: number;
};

export type HabitSchedule = DailySchedule | WeekdaysSchedule | TimesPerWeekSchedule;

/** One row of `habit_logs`, as a plain value. */
export type HabitLog = {
  date: DateString;
  /** Measured amount. Omitted means "checked off" = 1. */
  value?: number;
};

export type DayStatus =
  /** Scheduled and done. */
  | "completed"
  /** Scheduled, the day is over, not done. Grey in the UI — never red. */
  | "missed"
  /** Not required on this day. */
  | "not_scheduled"
  /** Scheduled, still today (or this week) — not a miss yet. */
  | "pending"
  /** After today. */
  | "future"
  /** Before the habit existed / before the requested window. */
  | "before_start";

export type DayCell = {
  date: DateString;
  status: DayStatus;
  /** Logged amount (0 when there is no log). */
  value: number;
  /** Whether the habit was required on this date. */
  scheduled: boolean;
};

export type StreakOptions = {
  /**
   * The user's today, as a local calendar date. Defaults to the host's today,
   * but callers should pass the user's own date explicitly.
   */
  today?: DateString;
  /** Value needed for a day to count as complete. Default 1. */
  targetValue?: number;
  /** First day the habit was active. Days before it are `before_start`. */
  startDate?: DateString;
  /** Heatmap window start. Defaults to the earlier of the first log and `to - 364`. */
  from?: DateString;
  /** Heatmap window end. Defaults to `today`. */
  to?: DateString;
  /** Days let off: resting, or covered by a free day. Neither a miss nor a completion, unless it was done anyway. */
  skips?: ReadonlySet<DateString>;
  /** Safety bound on the number of generated day cells. Default 1830 (~5y). */
  maxDays?: number;
};

export type StreakResult = {
  /** Unit of the streak counts: 'day' normally, 'week' for N-times-per-week. */
  unit: "day" | "week";
  currentStreak: number;
  longestStreak: number;
  /** 0..1 over the elapsed, scheduled part of the window. */
  completionRate: number;
  /** Scheduled units that have finished (today excluded while still open). */
  scheduledCount: number;
  completedCount: number;
  /** Per-day cells for the heatmap, ascending, gaps filled in. */
  days: DayCell[];
  lastCompletedDate: DateString | null;
  /** True when today is required but not yet logged — the "nudge" state. */
  dueToday: boolean;
  /** True when today is required and already logged. */
  completedToday: boolean;
};

const DEFAULT_MAX_DAYS = 1830;

function normaliseWeekdays(schedule: WeekdaysSchedule): Set<number> {
  const set = new Set<number>();
  for (const d of schedule.weekdays) {
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      throw new RangeError(`weekdays must be integers 0-6, got ${d}`);
    }
    set.add(d);
  }
  return set;
}

/** Is the habit required on this date? For times_per_week every day is eligible. */
export function isScheduled(schedule: HabitSchedule, date: DateString): boolean {
  switch (schedule.kind) {
    case "daily":
      return true;
    case "weekdays":
      return normaliseWeekdays(schedule).has(dayOfWeek(date));
    case "times_per_week":
      return true;
    default: {
      const never: never = schedule;
      throw new RangeError(`Unknown schedule: ${JSON.stringify(never)}`);
    }
  }
}

/** Is it asked for on this one day? "Three times a week" never is. */
export const isDue = (schedule: HabitSchedule, date: DateString) => schedule.kind !== "times_per_week" && isScheduled(schedule, date);

/** Collapse logs to date -> total value, tolerating duplicates and out-of-order input. */
function indexLogs(logs: readonly HabitLog[]): Map<DateString, number> {
  const byDate = new Map<DateString, number>();
  for (const log of logs) {
    const value = log.value ?? 1;
    if (!Number.isFinite(value)) continue;
    byDate.set(log.date, (byDate.get(log.date) ?? 0) + value);
  }
  return byDate;
}

export function computeStreaks(
  schedule: HabitSchedule,
  logs: readonly HabitLog[],
  options: StreakOptions = {},
): StreakResult {
  const today = options.today ?? todayLocal();
  const target = options.targetValue ?? 1;
  const maxDays = options.maxDays ?? DEFAULT_MAX_DAYS;
  const byDate = indexLogs(logs);

  const logDates = [...byDate.keys()].sort(compareDates);
  const firstLog = logDates[0];
  const lastLog = logDates[logDates.length - 1];

  const windowEnd = options.to ?? today;
  const defaultStart = minDate(firstLog ?? windowEnd, addDays(windowEnd, -364));
  let windowStart = options.from ?? defaultStart;
  // An explicit `from` is honoured as-is (a fixed heatmap grid wants the
  // pre-habit cells rendered as `before_start`); the default start is clamped.
  if (!options.from && options.startDate && isBefore(windowStart, options.startDate)) {
    windowStart = options.startDate;
  }
  if (isAfter(windowStart, windowEnd)) windowStart = windowEnd;
  if (diffDays(windowEnd, windowStart) + 1 > maxDays) {
    windowStart = addDays(windowEnd, -(maxDays - 1));
  }

  const isDone = (date: DateString): boolean => (byDate.get(date) ?? 0) >= target;
  const active = (date: DateString): boolean =>
    !options.startDate || !isBefore(date, options.startDate);
  const required = (date: DateString): boolean =>
    isScheduled(schedule, date) && !(options.skips?.has(date) && !isDone(date));

  const days: DayCell[] =
    schedule.kind === "times_per_week"
      ? timesPerWeekCells(schedule, windowStart, windowEnd, today, byDate, target, active, options.skips)
      : eachDay(windowStart, windowEnd).map((date) => {
          const value = byDate.get(date) ?? 0;
          const scheduled = active(date) && required(date);
          let status: DayStatus;
          if (!active(date)) status = "before_start";
          else if (isAfter(date, today)) status = value >= target ? "completed" : "future";
          else if (!scheduled) status = value >= target ? "completed" : "not_scheduled";
          else if (value >= target) status = "completed";
          else if (date === today) status = "pending";
          else status = "missed";
          return { date, status, value, scheduled };
        });

  const lastCompletedDate =
    [...logDates].reverse().find((d) => isDone(d) && !isAfter(d, today)) ?? null;

  if (schedule.kind === "times_per_week") {
    return {
      unit: "week",
      ...timesPerWeekStreaks(schedule, byDate, target, today, firstLog, lastLog, active, options.skips),
      days,
      lastCompletedDate,
      dueToday: !options.skips?.has(today) && weekShortfall(schedule, byDate, target, today, active, options.skips) > 0,
      completedToday: isDone(today),
    };
  }

  // ---- current streak: walk backwards from today ----
  // Today is never a miss; if it's scheduled and unlogged we simply start at
  // yesterday, so a streak ending yesterday is still "alive".
  let currentStreak = 0;
  const floor = firstLog ? minDate(firstLog, options.startDate ?? firstLog) : null;
  if (floor) {
    let cursor = today;
    if (required(cursor) && active(cursor) && !isDone(cursor)) {
      cursor = addDays(cursor, -1);
    }
    while (!isBefore(cursor, floor)) {
      if (!active(cursor) || !required(cursor)) {
        cursor = addDays(cursor, -1);
        continue;
      }
      if (!isDone(cursor)) break;
      currentStreak++;
      cursor = addDays(cursor, -1);
    }
  }

  // ---- longest streak: sweep every scheduled day the habit has existed for ----
  let longestStreak = currentStreak;
  if (firstLog) {
    const sweepStart = options.startDate ? maxDate(options.startDate, firstLog) : firstLog;
    let run = 0;
    for (const date of eachDay(sweepStart, today)) {
      if (!required(date)) continue;
      if (isDone(date)) {
        run++;
        if (run > longestStreak) longestStreak = run;
      } else if (date !== today) {
        run = 0;
      }
    }
  }

  // ---- completion rate over the window, excluding an unfinished today ----
  let scheduledCount = 0;
  let completedCount = 0;
  for (const cell of days) {
    if (!cell.scheduled || isAfter(cell.date, today)) continue;
    if (cell.date === today && cell.status === "pending") continue;
    scheduledCount++;
    if (cell.status === "completed") completedCount++;
  }

  return {
    unit: "day",
    currentStreak,
    longestStreak,
    completionRate: scheduledCount === 0 ? 0 : completedCount / scheduledCount,
    scheduledCount,
    completedCount,
    days,
    lastCompletedDate,
    dueToday: active(today) && required(today) && !isDone(today),
    completedToday: isDone(today),
  };
}

// ---------------------------------------------------------------------------
// N-times-per-week
//
// Judgement call: for this schedule the *week* is the streak unit, because no
// individual day is required — only the weekly quota is. `unit` on the result
// tells the UI whether to render "5 days" or "5 weeks".
// ---------------------------------------------------------------------------

function weekKey(schedule: TimesPerWeekSchedule, date: DateString): DateString {
  return startOfWeek(date, schedule.weekStartsOn ?? 1);
}

/** How many qualifying days were logged in the week containing `date`. */
function weekCount(
  schedule: TimesPerWeekSchedule,
  byDate: Map<DateString, number>,
  target: number,
  date: DateString,
  active: (d: DateString) => boolean,
  upTo?: DateString,
): number {
  const start = weekKey(schedule, date);
  let count = 0;
  for (const day of eachDay(start, addDays(start, 6))) {
    if (upTo && isAfter(day, upTo)) break;
    if (!active(day)) continue;
    if ((byDate.get(day) ?? 0) >= target) count++;
  }
  return count;
}

/** Fewer times are asked of a week you rested through part of: 4 a week with 3 days off becomes 3. */
export function weekNeeds(schedule: TimesPerWeekSchedule, date: DateString, skips?: ReadonlySet<DateString>): number {
  if (!skips?.size) return schedule.timesPerWeek;
  const start = weekKey(schedule, date);
  const free = eachDay(start, addDays(start, 6)).filter((d) => !skips.has(d)).length;
  return Math.ceil((schedule.timesPerWeek * free) / 7);
}

function weekShortfall(
  schedule: TimesPerWeekSchedule,
  byDate: Map<DateString, number>,
  target: number,
  today: DateString,
  active: (d: DateString) => boolean,
  skips?: ReadonlySet<DateString>,
): number {
  const needed = weekNeeds(schedule, today, skips);
  return Math.max(0, needed - weekCount(schedule, byDate, target, today, active));
}

function timesPerWeekCells(
  schedule: TimesPerWeekSchedule,
  from: DateString,
  to: DateString,
  today: DateString,
  byDate: Map<DateString, number>,
  target: number,
  active: (d: DateString) => boolean,
  skips?: ReadonlySet<DateString>,
): DayCell[] {
  const quotaMet = new Map<DateString, boolean>();
  return eachDay(from, to).map((date) => {
    const value = byDate.get(date) ?? 0;
    const done = value >= target;
    const key = weekKey(schedule, date);
    if (!quotaMet.has(key)) {
      quotaMet.set(key, weekCount(schedule, byDate, target, date, active) >= weekNeeds(schedule, date, skips));
    }
    let status: DayStatus;
    if (!active(date)) status = "before_start";
    else if (done) status = "completed";
    else if (isAfter(date, today)) status = "future";
    else if (quotaMet.get(key) || skips?.has(date)) status = "not_scheduled"; // quota already met, or resting: neutral
    else if (!isBefore(key, weekKey(schedule, today))) status = "pending"; // week still open
    else status = "missed";
    // Every day is "eligible" but only quota days are required; mark the days
    // that actually counted so the completion rate below reads cleanly.
    return { date, status, value, scheduled: done || status === "missed" };
  });
}

function timesPerWeekStreaks(
  schedule: TimesPerWeekSchedule,
  byDate: Map<DateString, number>,
  target: number,
  today: DateString,
  firstLog: DateString | undefined,
  lastLog: DateString | undefined,
  active: (d: DateString) => boolean,
  skips?: ReadonlySet<DateString>,
): {
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
  scheduledCount: number;
  completedCount: number;
} {
  if (schedule.timesPerWeek <= 0) {
    throw new RangeError(`timesPerWeek must be positive, got ${schedule.timesPerWeek}`);
  }
  if (!firstLog || !lastLog) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      completionRate: 0,
      scheduledCount: 0,
      completedCount: 0,
    };
  }

  const quotaOf = (weekStart: DateString) => weekNeeds(schedule, weekStart, skips);
  const thisWeek = weekKey(schedule, today);
  const met = (weekStart: DateString) =>
    weekCount(schedule, byDate, target, weekStart, active) >= quotaOf(weekStart);

  // Current: count back from this week. The current week can't break the
  // streak while it's still running — same rule as "today is not a miss".
  let currentStreak = 0;
  let cursor = met(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  const floor = weekKey(schedule, firstLog);
  while (!isBefore(cursor, floor)) {
    if (!met(cursor)) break;
    if (quotaOf(cursor) > 0) currentStreak++; // a week off entirely carries the streak without adding to it
    cursor = addDays(cursor, -7);
  }

  let longestStreak = currentStreak;
  let run = 0;
  let scheduledCount = 0;
  let completedCount = 0;
  for (let w = floor; !isAfter(w, thisWeek); w = addDays(w, 7)) {
    const count = weekCount(schedule, byDate, target, w, active);
    const quota = quotaOf(w);
    if (quota === 0) continue;
    if (count >= quota) {
      run++;
      if (run > longestStreak) longestStreak = run;
    } else if (w !== thisWeek) {
      run = 0;
    }
    // An unfinished current week that hasn't met quota yet isn't counted
    // against the rate.
    if (w === thisWeek && count < quota) continue;
    scheduledCount += quota;
    completedCount += Math.min(count, quota);
  }

  return {
    currentStreak,
    longestStreak,
    completionRate: scheduledCount === 0 ? 0 : completedCount / scheduledCount,
    scheduledCount,
    completedCount,
  };
}
