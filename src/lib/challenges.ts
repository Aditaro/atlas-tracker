/**
 * Challenge attempts — 75 Hard and friends.
 *
 * A challenge is a set of rules that must *all* be satisfied every day for
 * `durationDays` consecutive days. In `strict_mode` a single missed day fails
 * the whole attempt and the next attempt restarts at day 1; the failed attempt
 * is kept as history rather than deleted.
 *
 * Two rules mirror the rest of the app:
 *   - days after today are `pending`, never `failed` — you cannot fail a day
 *     that hasn't happened;
 *   - today itself is `pending` until it is over, so an unfinished today never
 *     triggers a strict-mode restart mid-afternoon.
 */
import { type DateString, addDays, diffDays, eachDay, isAfter, isBefore, todayLocal } from "./dates";

export type ChallengeRuleKind = "bool" | "count" | "duration" | "metric" | "note";

export type ChallengeRule = {
  id: string;
  label?: string;
  kind: ChallengeRuleKind;
  /** Threshold for count/duration/metric rules. Defaults to 1. */
  targetValue?: number;
  /** Optional auto-tick source, e.g. `exercise`/`habit` — not evaluated here. */
  sourceType?: string;
  sourceId?: string;
};

export type ChallengeRuleLog = {
  ruleId: string;
  /** Measured amount, for count/duration/metric rules. */
  value?: number;
  /** Explicit tick, for bool rules. */
  done?: boolean;
};

export type ChallengeDayLog = {
  date: DateString;
  logs?: readonly ChallengeRuleLog[];
};

export type ChallengeAttemptInput = {
  startedOn: DateString;
  durationDays: number;
  strictMode?: boolean;
  rules: readonly ChallengeRule[];
  dayLogs?: readonly ChallengeDayLog[];
};

export type ChallengeDayStatus =
  | "passed"
  | "failed"
  /** Today, or a future day — outcome not yet decided. */
  | "pending"
  /** After a strict-mode failure: the attempt is over, the day is moot. */
  | "void";

export type ChallengeDayResult = {
  date: DateString;
  /** 1-based day number within the attempt. */
  dayIndex: number;
  status: ChallengeDayStatus;
  satisfiedRuleIds: string[];
  unsatisfiedRuleIds: string[];
  /** 0..1 — how much of the day's checklist is done. */
  rulePct: number;
};

export type ChallengeOutcome = "not_started" | "in_progress" | "completed" | "failed";

export type ChallengeAttemptProgress = {
  days: ChallengeDayResult[];
  /** 1-based index of today within the attempt, or `null` if outside it. */
  currentDayIndex: number | null;
  /** Last day of the attempt. */
  endsOn: DateString;
  outcome: ChallengeOutcome;
  passedDays: number;
  failedDays: number;
  pendingDays: number;
  /** Strict mode only: the day the attempt died. */
  failedOnDayIndex: number | null;
  failedOn: DateString | null;
  /** True when a fresh attempt must start at day 1. */
  mustRestart: boolean;
  /** Passed days / duration, 0..1. */
  completionPct: number;
  /** Days of the attempt still ahead (today included while it's open). */
  daysRemaining: number;
};

export type ChallengeOptions = {
  /** The user's today, as a local calendar date. */
  today?: DateString;
};

/** Is one rule satisfied by its log for a day? */
export function isRuleSatisfied(rule: ChallengeRule, log: ChallengeRuleLog | undefined): boolean {
  if (!log) return false;
  if (rule.kind === "bool") {
    // A bool rule can also be ticked by a value of 1 from an auto-tick source.
    return log.done === true || (typeof log.value === "number" && log.value >= 1);
  }
  const target = rule.targetValue ?? 1;
  if (typeof log.value === "number") return log.value >= target;
  // No measurement but explicitly ticked: honour the tick.
  return log.done === true;
}

function evaluateDay(
  rules: readonly ChallengeRule[],
  logs: readonly ChallengeRuleLog[] | undefined,
): { satisfiedRuleIds: string[]; unsatisfiedRuleIds: string[] } {
  const byRule = new Map<string, ChallengeRuleLog>();
  for (const log of logs ?? []) {
    const existing = byRule.get(log.ruleId);
    if (!existing) {
      byRule.set(log.ruleId, log);
    } else {
      // Multiple logs for one rule accumulate (e.g. two separate workouts).
      byRule.set(log.ruleId, {
        ruleId: log.ruleId,
        value: (existing.value ?? 0) + (log.value ?? 0),
        done: existing.done === true || log.done === true,
      });
    }
  }
  const satisfiedRuleIds: string[] = [];
  const unsatisfiedRuleIds: string[] = [];
  for (const rule of rules) {
    if (isRuleSatisfied(rule, byRule.get(rule.id))) satisfiedRuleIds.push(rule.id);
    else unsatisfiedRuleIds.push(rule.id);
  }
  return { satisfiedRuleIds, unsatisfiedRuleIds };
}

export function computeAttemptProgress(
  attempt: ChallengeAttemptInput,
  options: ChallengeOptions = {},
): ChallengeAttemptProgress {
  const today = options.today ?? todayLocal();
  const { startedOn, rules } = attempt;
  const strict = attempt.strictMode ?? false;
  const duration = Math.floor(attempt.durationDays);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new RangeError(`durationDays must be a positive integer, got ${attempt.durationDays}`);
  }

  const endsOn = addDays(startedOn, duration - 1);
  const logsByDate = new Map<DateString, ChallengeRuleLog[]>();
  for (const dayLog of attempt.dayLogs ?? []) {
    const bucket = logsByDate.get(dayLog.date) ?? [];
    bucket.push(...(dayLog.logs ?? []));
    logsByDate.set(dayLog.date, bucket);
  }

  const days: ChallengeDayResult[] = [];
  let failedOnDayIndex: number | null = null;
  let failedOn: DateString | null = null;

  eachDay(startedOn, endsOn).forEach((date, i) => {
    const dayIndex = i + 1;
    const { satisfiedRuleIds, unsatisfiedRuleIds } = evaluateDay(rules, logsByDate.get(date));
    const rulePct = rules.length === 0 ? 1 : satisfiedRuleIds.length / rules.length;

    let status: ChallengeDayStatus;
    if (strict && failedOnDayIndex !== null) {
      // The attempt already died; later days never happened.
      status = "void";
    } else if (isAfter(date, today) || date === today) {
      // Today is still open — an incomplete checklist is not a failure yet.
      status = unsatisfiedRuleIds.length === 0 ? "passed" : "pending";
    } else {
      status = unsatisfiedRuleIds.length === 0 ? "passed" : "failed";
    }

    if (status === "failed" && strict && failedOnDayIndex === null) {
      failedOnDayIndex = dayIndex;
      failedOn = date;
    }

    days.push({ date, dayIndex, status, satisfiedRuleIds, unsatisfiedRuleIds, rulePct });
  });

  const passedDays = days.filter((d) => d.status === "passed").length;
  const failedDays = days.filter((d) => d.status === "failed").length;
  const pendingDays = days.filter((d) => d.status === "pending").length;

  const currentDayIndex =
    isBefore(today, startedOn) || isAfter(today, endsOn) ? null : diffDays(today, startedOn) + 1;

  let outcome: ChallengeOutcome;
  if (strict && failedOnDayIndex !== null) outcome = "failed";
  else if (isBefore(today, startedOn)) outcome = "not_started";
  // A non-strict attempt that runs out its duration is "completed" even with
  // misses — tolerating them is the whole point. `passedDays` carries the detail.
  else if (isAfter(today, endsOn)) outcome = "completed";
  else outcome = "in_progress";

  const daysRemaining =
    outcome === "failed" ? 0 : isAfter(today, endsOn) ? 0 : Math.max(0, diffDays(endsOn, today) + 1);

  return {
    days,
    currentDayIndex,
    endsOn,
    outcome,
    passedDays,
    failedDays,
    pendingDays,
    failedOnDayIndex,
    failedOn,
    mustRestart: outcome === "failed",
    completionPct: duration === 0 ? 0 : passedDays / duration,
    daysRemaining,
  };
}

/** The day a restarted attempt would begin: the day after the failure. */
export function restartDate(progress: ChallengeAttemptProgress, today: DateString): DateString {
  if (!progress.mustRestart || !progress.failedOn) return today;
  const dayAfterFailure = addDays(progress.failedOn, 1);
  return isBefore(dayAfterFailure, today) ? today : dayAfterFailure;
}
