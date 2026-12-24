/**
 * Goal progress.
 *
 * A goal never stores the number you typed — it links to a source in another
 * module (`goal_links.source_type` + `aggregation`) and derives progress from
 * that module's rows. This file does two things:
 *
 *   1. `resolveAggregation` turns a list of dated numeric points into the one
 *      number the goal cares about (count / sum / latest / streak / balance /
 *      max);
 *   2. `computeGoalProgress` turns that number plus the goal's window into
 *      progress, an on-track verdict, and the per-day rate needed to finish.
 *
 * Both are pure, take plain values, and know nothing about the database.
 */
import {
  type DateString,
  addDays,
  compareDates,
  diffDays,
  isAfter,
  isBefore,
  todayLocal,
} from "./dates";

/** Which way "better" runs. `increase` = reach at least target; `decrease` = get down to it. */
export type GoalDirection = "increase" | "decrease" | "up" | "down";

export type GoalAggregation =
  | "count"
  | "sum"
  | "latest"
  | "streak"
  | "balance"
  | "max"
  | "max_weight"
  | "min";

export type SourcePoint = { date: DateString; value?: number; /** False for a part-done habit log. */ done?: boolean };

export type GoalInput = {
  targetValue: number;
  direction?: GoalDirection;
  /** Where progress is measured from. Defaults to 0 for `increase`. */
  baselineValue?: number;
  startsOn?: DateString;
  dueOn?: DateString;
  status?: GoalStatus;
};

export type GoalStatus = "active" | "paused" | "achieved" | "abandoned";

export type GoalProgressOptions = {
  /** The user's today, as a local calendar date. */
  today?: DateString;
};

export type GoalProgress = {
  current: number;
  target: number;
  baseline: number;
  direction: "increase" | "decrease";
  /** 0..1, clamped. */
  pct: number;
  /** Unclamped, so overshoot is visible ("you're at 130% of target"). */
  pctRaw: number;
  /** Amount still to move. 0 once complete. */
  remaining: number;
  complete: boolean;
  /**
   * Is progress at least as far along as time is?
   * With no deadline there is nothing to be late for, so this is `true`.
   */
  onTrack: boolean;
  /** Fraction of the goal's window that has elapsed, 0..1. `null` with no deadline. */
  elapsedPct: number | null;
  /** Per-day movement needed from today to hit target by `dueOn`. */
  requiredRate: number | null;
  /** Days from today to `dueOn`, inclusive of today. `null` with no deadline. */
  daysRemaining: number | null;
  /** Days from `startsOn` to today, inclusive. `null` without a start. */
  daysElapsed: number | null;
  /** Realised movement per elapsed day. `null` without a start. */
  actualRate: number | null;
  /** True when `dueOn` is in the past and the goal is not complete. */
  overdue: boolean;
  hasDeadline: boolean;
};

function normaliseDirection(direction?: GoalDirection): "increase" | "decrease" {
  if (direction === "decrease" || direction === "down") return "decrease";
  return "increase";
}

/**
 * Collapse a module's dated rows into the single number a goal tracks.
 *
 * `points` are plain `{ date, value }` — the caller maps habit logs, metric
 * points, transactions, or sets onto that shape.
 */
export function resolveAggregation(
  aggregation: GoalAggregation,
  points: readonly SourcePoint[],
  options: { openingValue?: number; today?: DateString } = {},
): number {
  const values = points.map((p) => (typeof p.value === "number" ? p.value : 1));
  const completed = points.filter((p) => p.done !== false);
  switch (aggregation) {
    case "count":
      return completed.length;
    case "sum":
      return values.reduce((a, b) => a + b, 0);
    case "balance":
      return (options.openingValue ?? 0) + values.reduce((a, b) => a + b, 0);
    case "latest": {
      if (points.length === 0) return options.openingValue ?? 0;
      // Last point at the latest date wins (a same-day correction overrides).
      const last = points.reduce((a, b) => (compareDates(b.date, a.date) >= 0 ? b : a));
      return typeof last.value === "number" ? last.value : 1;
    }
    case "max":
    case "max_weight":
      // A fold, not `Math.max(...values)` — spreading a long series (a year of
      // sets) overflows the argument stack.
      return values.length === 0
        ? (options.openingValue ?? 0)
        : values.reduce((a, b) => (b > a ? b : a), values[0]);
    case "min":
      return values.length === 0
        ? (options.openingValue ?? 0)
        : values.reduce((a, b) => (b < a ? b : a), values[0]);
    case "streak":
      return currentDailyStreak(completed, options.today ?? todayLocal());
    default: {
      const never: never = aggregation;
      throw new RangeError(`Unknown aggregation: ${String(never)}`);
    }
  }
}

/**
 * Consecutive days ending today or yesterday.
 *
 * Yesterday counts because today isn't over — the same "today is not a miss"
 * rule streaks.ts uses. For schedule-aware streaks use `computeStreaks`.
 */
function currentDailyStreak(points: readonly SourcePoint[], today: DateString): number {
  const dates = new Set(points.map((p) => p.date));
  if (dates.size === 0) return 0;
  let cursor = dates.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (dates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Progress for a goal, given its already-resolved source value.
 *
 * `onTrack` compares elapsed time against progress made across
 * `startsOn` → `dueOn`. `requiredRate` is the per-day movement needed from
 * today onwards to still finish on time.
 */
export function computeGoalProgress(
  goal: GoalInput,
  currentValue: number,
  options: GoalProgressOptions = {},
): GoalProgress {
  const today = options.today ?? todayLocal();
  const direction = normaliseDirection(goal.direction);
  const target = goal.targetValue;
  const current = Number.isFinite(currentValue) ? currentValue : 0;
  const baseline = goal.baselineValue ?? (direction === "increase" ? 0 : current);

  const span = target - baseline;
  const moved = current - baseline;

  let pctRaw: number;
  if (span === 0) {
    // Nothing to move: either already there, or the goal is malformed.
    pctRaw = direction === "increase" ? (current >= target ? 1 : 0) : current <= target ? 1 : 0;
  } else {
    pctRaw = moved / span;
  }
  // `0 / -5` is -0, which renders as "-0%" and compares oddly. Normalise it.
  if (Object.is(pctRaw, -0)) pctRaw = 0;
  const pct = pctRaw < 0 ? 0 : pctRaw > 1 ? 1 : pctRaw;

  const complete =
    goal.status === "achieved" || (direction === "increase" ? current >= target : current <= target);

  const remaining = complete ? 0 : Math.abs(target - current);

  const hasDeadline = Boolean(goal.dueOn);
  const daysRemaining = goal.dueOn
    ? isBefore(goal.dueOn, today)
      ? 0
      : diffDays(goal.dueOn, today) + 1
    : null;
  const daysElapsed = goal.startsOn
    ? isBefore(today, goal.startsOn)
      ? 0
      : diffDays(today, goal.startsOn) + 1
    : null;

  let elapsedPct: number | null = null;
  if (goal.dueOn) {
    const start = goal.startsOn ?? today;
    const totalDays = diffDays(goal.dueOn, start) + 1;
    if (totalDays <= 0) {
      elapsedPct = 1;
    } else if (isBefore(today, start)) {
      elapsedPct = 0;
    } else {
      const used = diffDays(today, start) + 1;
      elapsedPct = Math.min(1, used / totalDays);
    }
  }

  const overdue = Boolean(goal.dueOn && isAfter(today, goal.dueOn) && !complete);

  let requiredRate: number | null = null;
  if (!complete && daysRemaining !== null && daysRemaining > 0) {
    requiredRate = remaining / daysRemaining;
  }

  const actualRate = daysElapsed !== null && daysElapsed > 0 ? moved / daysElapsed : null;

  let onTrack: boolean;
  if (complete) onTrack = true;
  else if (elapsedPct === null) onTrack = true; // no deadline: can't be behind
  else if (overdue) onTrack = false;
  else onTrack = pct + 1e-9 >= elapsedPct;

  return {
    current,
    target,
    baseline,
    direction,
    pct,
    pctRaw,
    remaining,
    complete,
    onTrack,
    elapsedPct,
    requiredRate,
    daysRemaining,
    daysElapsed,
    actualRate,
    overdue,
    hasDeadline,
  };
}

/** Resolve then compute, for the common case of a link plus its source rows. */
export function computeGoalProgressFromPoints(
  goal: GoalInput,
  aggregation: GoalAggregation,
  points: readonly SourcePoint[],
  options: GoalProgressOptions & { openingValue?: number } = {},
): GoalProgress {
  const today = options.today ?? todayLocal();
  const current = resolveAggregation(aggregation, points, {
    openingValue: options.openingValue,
    today,
  });
  return computeGoalProgress(goal, current, { today });
}

/**
 * The day the number got to its target, or null if it isn't there. Marking a goal achieved by hand doesn't count.
 * ponytail: a value that crosses its target more than once gets one of those days, not always the last.
 */
export function reachedOn(...[goal, aggregation, points, options = {}]: Parameters<typeof computeGoalProgressFromPoints>): DateString | null {
  const last = options.today ?? todayLocal();
  const days = [...new Set(points.map((p) => p.date))].filter((d) => d <= last).sort();
  const there = (day: DateString) => computeGoalProgressFromPoints({ ...goal, status: "active" }, aggregation, points.filter((p) => p.date <= day), { ...options, today: day }).complete;
  if (!days.length || !there(days[days.length - 1])) return null;
  let before = -1, on = days.length - 1;
  while (on - before > 1) { const middle = (before + on) >> 1; if (there(days[middle])) on = middle; else before = middle; }
  return days[on];
}
