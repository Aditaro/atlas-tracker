import { describe, expect, it } from "vitest";

import { eachDay } from "./dates";
import {
  type ChallengeAttemptInput,
  type ChallengeDayLog,
  type ChallengeRule,
  computeAttemptProgress,
  isRuleSatisfied,
  restartDate,
} from "./challenges";

/** A cut-down 75 Hard: two workouts, water, reading, no alcohol. */
const RULES: ChallengeRule[] = [
  { id: "workouts", label: "Two 45-minute workouts", kind: "count", targetValue: 2 },
  { id: "water", label: "Drink 4L of water", kind: "metric", targetValue: 4 },
  { id: "reading", label: "Read 10 pages", kind: "count", targetValue: 10 },
  { id: "no_alcohol", label: "No alcohol", kind: "bool" },
];

const START = "2024-03-01";

/** A day where every rule is satisfied. */
const perfectDay = (date: string): ChallengeDayLog => ({
  date,
  logs: [
    { ruleId: "workouts", value: 2 },
    { ruleId: "water", value: 4 },
    { ruleId: "reading", value: 30 },
    { ruleId: "no_alcohol", done: true },
  ],
});

/** A day where one rule falls short. */
const failedDay = (date: string): ChallengeDayLog => ({
  date,
  logs: [
    { ruleId: "workouts", value: 1 }, // only one workout
    { ruleId: "water", value: 4 },
    { ruleId: "reading", value: 30 },
    { ruleId: "no_alcohol", done: true },
  ],
});

const attempt = (over: Partial<ChallengeAttemptInput> = {}): ChallengeAttemptInput => ({
  startedOn: START,
  durationDays: 75,
  strictMode: true,
  rules: RULES,
  dayLogs: [],
  ...over,
});

const perfectRun = (from: string, to: string) => eachDay(from, to).map(perfectDay);

const dayStatus = (
  progress: { days: { date: string; status: string }[] },
  date: string,
): string | undefined => progress.days.find((d) => d.date === date)?.status;

describe("isRuleSatisfied", () => {
  it("requires a bool rule to be ticked", () => {
    const rule: ChallengeRule = { id: "r", kind: "bool" };
    expect(isRuleSatisfied(rule, { ruleId: "r", done: true })).toBe(true);
    expect(isRuleSatisfied(rule, { ruleId: "r", done: false })).toBe(false);
    expect(isRuleSatisfied(rule, undefined)).toBe(false);
    // An auto-tick source supplies a value rather than a tick.
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 1 })).toBe(true);
  });

  it("compares count and metric rules against their target", () => {
    const rule: ChallengeRule = { id: "r", kind: "count", targetValue: 2 };
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 2 })).toBe(true);
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 3 })).toBe(true);
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 1 })).toBe(false);
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 0 })).toBe(false);
  });

  it("defaults a missing target to 1", () => {
    const rule: ChallengeRule = { id: "r", kind: "count" };
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 1 })).toBe(true);
    expect(isRuleSatisfied(rule, { ruleId: "r", value: 0 })).toBe(false);
  });

  it("handles fractional metric values", () => {
    const rule: ChallengeRule = { id: "water", kind: "metric", targetValue: 4 };
    expect(isRuleSatisfied(rule, { ruleId: "water", value: 3.9 })).toBe(false);
    expect(isRuleSatisfied(rule, { ruleId: "water", value: 4.0 })).toBe(true);
  });
});

describe("day evaluation", () => {
  it("passes a day only when every rule is satisfied", () => {
    const progress = computeAttemptProgress(attempt({ dayLogs: [perfectDay(START)] }), {
      today: "2024-03-02",
    });
    expect(dayStatus(progress, START)).toBe("passed");
    expect(progress.days[0].unsatisfiedRuleIds).toEqual([]);
    expect(progress.days[0].rulePct).toBe(1);
  });

  it("fails a past day with a single unsatisfied rule", () => {
    const progress = computeAttemptProgress(attempt({ dayLogs: [failedDay(START)] }), {
      today: "2024-03-02",
    });
    expect(dayStatus(progress, START)).toBe("failed");
    expect(progress.days[0].unsatisfiedRuleIds).toEqual(["workouts"]);
    expect(progress.days[0].rulePct).toBeCloseTo(0.75);
  });

  it("fails a past day with no logs at all", () => {
    const progress = computeAttemptProgress(attempt(), { today: "2024-03-02" });
    expect(dayStatus(progress, START)).toBe("failed");
    expect(progress.days[0].satisfiedRuleIds).toEqual([]);
  });

  it("accumulates repeated logs for one rule", () => {
    // Two separate workouts logged during the day add up to the target of 2.
    const dayLogs: ChallengeDayLog[] = [
      {
        date: START,
        logs: [
          { ruleId: "workouts", value: 1 },
          { ruleId: "workouts", value: 1 },
          { ruleId: "water", value: 4 },
          { ruleId: "reading", value: 10 },
          { ruleId: "no_alcohol", done: true },
        ],
      },
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-02" });
    expect(dayStatus(progress, START)).toBe("passed");
  });

  it("merges several day-log entries for the same date", () => {
    const dayLogs: ChallengeDayLog[] = [
      { date: START, logs: [{ ruleId: "workouts", value: 2 }] },
      { date: START, logs: [{ ruleId: "water", value: 4 }] },
      {
        date: START,
        logs: [
          { ruleId: "reading", value: 10 },
          { ruleId: "no_alcohol", done: true },
        ],
      },
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-02" });
    expect(dayStatus(progress, START)).toBe("passed");
  });
});

describe("pending days", () => {
  it("marks future days pending, never failed", () => {
    const progress = computeAttemptProgress(attempt({ dayLogs: perfectRun(START, "2024-03-05") }), {
      today: "2024-03-05",
    });
    expect(dayStatus(progress, "2024-03-06")).toBe("pending");
    expect(dayStatus(progress, "2024-05-14")).toBe("pending");
    expect(progress.failedDays).toBe(0);
    expect(progress.pendingDays).toBe(70);
  });

  it("keeps today pending until its checklist is complete", () => {
    // Half of today's rules done at lunchtime — not a failure, and crucially
    // not a strict-mode restart.
    const dayLogs = [
      ...perfectRun(START, "2024-03-04"),
      { date: "2024-03-05", logs: [{ ruleId: "water", value: 4 }] },
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-05" });
    expect(dayStatus(progress, "2024-03-05")).toBe("pending");
    expect(progress.outcome).toBe("in_progress");
    expect(progress.mustRestart).toBe(false);
    expect(progress.failedDays).toBe(0);
  });

  it("passes today as soon as the last rule is ticked", () => {
    const dayLogs = perfectRun(START, "2024-03-05");
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-05" });
    expect(dayStatus(progress, "2024-03-05")).toBe("passed");
    expect(progress.passedDays).toBe(5);
  });

  it("fails yesterday's incomplete day once the day is over", () => {
    const dayLogs = [
      ...perfectRun(START, "2024-03-04"),
      { date: "2024-03-05", logs: [{ ruleId: "water", value: 4 }] },
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-06" });
    expect(dayStatus(progress, "2024-03-05")).toBe("failed");
    expect(progress.mustRestart).toBe(true);
  });

  it("reports the current day index within the attempt", () => {
    const progress = computeAttemptProgress(attempt(), { today: "2024-03-10" });
    expect(progress.currentDayIndex).toBe(10);
    expect(progress.endsOn).toBe("2024-05-14"); // 75 days from March 1 inclusive
  });

  it("has no current day index before the attempt starts or after it ends", () => {
    expect(computeAttemptProgress(attempt(), { today: "2024-02-28" }).currentDayIndex).toBeNull();
    expect(computeAttemptProgress(attempt(), { today: "2024-02-28" }).outcome).toBe("not_started");
    expect(computeAttemptProgress(attempt(), { today: "2024-06-01" }).currentDayIndex).toBeNull();
  });
});

describe("strict mode", () => {
  it("fails the attempt on the first missed day, mid-attempt", () => {
    // 20 perfect days, then day 21 short by one workout, and it is now day 30.
    const dayLogs = [
      ...perfectRun(START, "2024-03-20"),
      failedDay("2024-03-21"),
      ...perfectRun("2024-03-22", "2024-03-29"),
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-30" });
    expect(progress.outcome).toBe("failed");
    expect(progress.mustRestart).toBe(true);
    expect(progress.failedOnDayIndex).toBe(21);
    expect(progress.failedOn).toBe("2024-03-21");
    expect(progress.passedDays).toBe(20);
    expect(progress.daysRemaining).toBe(0);
  });

  it("voids the days after the failure, even though they were logged perfectly", () => {
    const dayLogs = [
      ...perfectRun(START, "2024-03-20"),
      failedDay("2024-03-21"),
      ...perfectRun("2024-03-22", "2024-03-29"),
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-30" });
    expect(dayStatus(progress, "2024-03-20")).toBe("passed");
    expect(dayStatus(progress, "2024-03-21")).toBe("failed");
    // A naive implementation keeps counting these as passed and shows day 29
    // of 75 on a dead attempt.
    expect(dayStatus(progress, "2024-03-22")).toBe("void");
    expect(dayStatus(progress, "2024-03-29")).toBe("void");
    expect(progress.passedDays).toBe(20);
    expect(progress.completionPct).toBeCloseTo(20 / 75);
  });

  it("records only the first failure", () => {
    const dayLogs = [
      ...perfectRun(START, "2024-03-04"),
      failedDay("2024-03-05"),
      failedDay("2024-03-06"),
    ];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-10" });
    expect(progress.failedOnDayIndex).toBe(5);
    expect(progress.failedDays).toBe(1); // the later ones are void, not failed
  });

  it("survives a perfect run in progress", () => {
    const progress = computeAttemptProgress(attempt({ dayLogs: perfectRun(START, "2024-03-30") }), {
      today: "2024-03-30",
    });
    expect(progress.outcome).toBe("in_progress");
    expect(progress.mustRestart).toBe(false);
    expect(progress.failedOnDayIndex).toBeNull();
    expect(progress.passedDays).toBe(30);
    expect(progress.daysRemaining).toBe(46);
  });

  it("suggests a restart date after the failure", () => {
    const dayLogs = [...perfectRun(START, "2024-03-04"), failedDay("2024-03-05")];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-10" });
    // The failure is a week old, so a new attempt starts today, not back then.
    expect(restartDate(progress, "2024-03-10")).toBe("2024-03-10");
    // Noticed the morning after: start tomorrow-as-day-1 immediately.
    const fresh = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-06" });
    expect(restartDate(fresh, "2024-03-06")).toBe("2024-03-06");
  });

  it("leaves a healthy attempt's restart date alone", () => {
    const progress = computeAttemptProgress(attempt({ dayLogs: perfectRun(START, "2024-03-04") }), {
      today: "2024-03-04",
    });
    expect(restartDate(progress, "2024-03-04")).toBe("2024-03-04");
  });
});

describe("non-strict mode", () => {
  const lenient = (over: Partial<ChallengeAttemptInput> = {}) =>
    attempt({ strictMode: false, durationDays: 30, ...over });

  it("tolerates a missed day and keeps going", () => {
    const dayLogs = [
      ...perfectRun(START, "2024-03-04"),
      failedDay("2024-03-05"),
      ...perfectRun("2024-03-06", "2024-03-10"),
    ];
    const progress = computeAttemptProgress(lenient({ dayLogs }), { today: "2024-03-10" });
    expect(progress.outcome).toBe("in_progress");
    expect(progress.mustRestart).toBe(false);
    expect(progress.failedOnDayIndex).toBeNull();
    expect(progress.failedDays).toBe(1);
    expect(progress.passedDays).toBe(9);
    expect(dayStatus(progress, "2024-03-06")).toBe("passed"); // not voided
  });

  it("counts multiple misses without ending the attempt", () => {
    const dayLogs = [
      failedDay(START),
      ...perfectRun("2024-03-02", "2024-03-04"),
      failedDay("2024-03-05"),
      ...perfectRun("2024-03-06", "2024-03-09"),
    ];
    const progress = computeAttemptProgress(lenient({ dayLogs }), { today: "2024-03-10" });
    expect(progress.failedDays).toBe(2);
    expect(progress.passedDays).toBe(7);
    expect(progress.outcome).toBe("in_progress");
    expect(progress.days.some((d) => d.status === "void")).toBe(false);
  });

  it("completes when the duration runs out, misses and all", () => {
    const dayLogs = [
      ...perfectRun(START, "2024-03-10"),
      failedDay("2024-03-11"),
      ...perfectRun("2024-03-12", "2024-03-30"),
    ];
    const progress = computeAttemptProgress(lenient({ dayLogs }), { today: "2024-04-05" });
    expect(progress.outcome).toBe("completed");
    expect(progress.passedDays).toBe(29);
    expect(progress.failedDays).toBe(1);
    expect(progress.completionPct).toBeCloseTo(29 / 30);
    expect(progress.daysRemaining).toBe(0);
  });
});

describe("completed attempts", () => {
  it("completes a flawless strict attempt", () => {
    const dayLogs = perfectRun(START, "2024-05-14"); // all 75 days
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-05-15" });
    expect(progress.outcome).toBe("completed");
    expect(progress.passedDays).toBe(75);
    expect(progress.failedDays).toBe(0);
    expect(progress.pendingDays).toBe(0);
    expect(progress.completionPct).toBe(1);
    expect(progress.mustRestart).toBe(false);
    expect(progress.daysRemaining).toBe(0);
    expect(progress.currentDayIndex).toBeNull();
  });

  it("is still in progress on the final day itself", () => {
    const dayLogs = perfectRun(START, "2024-05-14");
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-05-14" });
    expect(progress.outcome).toBe("in_progress");
    expect(progress.currentDayIndex).toBe(75);
    expect(progress.daysRemaining).toBe(1);
    expect(progress.passedDays).toBe(75);
  });

  it("fails a strict attempt that stumbled on the very last day", () => {
    const dayLogs = [...perfectRun(START, "2024-05-13"), failedDay("2024-05-14")];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-05-15" });
    expect(progress.outcome).toBe("failed");
    expect(progress.failedOnDayIndex).toBe(75);
    expect(progress.passedDays).toBe(74);
  });
});

describe("edge cases", () => {
  it("produces exactly durationDays day rows", () => {
    for (const durationDays of [1, 7, 30, 75, 100]) {
      const progress = computeAttemptProgress(attempt({ durationDays }), { today: START });
      expect(progress.days).toHaveLength(durationDays);
      expect(progress.days[0].dayIndex).toBe(1);
      expect(progress.days[durationDays - 1].dayIndex).toBe(durationDays);
    }
  });

  it("handles a one-day challenge", () => {
    const progress = computeAttemptProgress(
      attempt({ durationDays: 1, dayLogs: [perfectDay(START)] }),
      { today: START },
    );
    expect(progress.days).toHaveLength(1);
    expect(progress.endsOn).toBe(START);
    expect(progress.outcome).toBe("in_progress");
    expect(progress.completionPct).toBe(1);
  });

  it("crosses month and leap-day boundaries", () => {
    const feb = attempt({ startedOn: "2024-02-26", durationDays: 5 });
    const progress = computeAttemptProgress(feb, { today: "2024-03-01" });
    expect(progress.days.map((d) => d.date)).toEqual([
      "2024-02-26",
      "2024-02-27",
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
    ]);
    expect(progress.endsOn).toBe("2024-03-01");
    expect(progress.currentDayIndex).toBe(5);
  });

  it("ignores logs dated outside the attempt window", () => {
    const dayLogs = [perfectDay("2024-02-20"), perfectDay(START)];
    const progress = computeAttemptProgress(attempt({ dayLogs }), { today: "2024-03-02" });
    expect(progress.days).toHaveLength(75);
    expect(progress.days[0].date).toBe(START);
    expect(progress.passedDays).toBe(1);
  });

  it("passes every day when a challenge has no rules", () => {
    const progress = computeAttemptProgress(
      attempt({ rules: [], durationDays: 3, dayLogs: [] }),
      { today: "2024-03-05" },
    );
    expect(progress.passedDays).toBe(3);
    expect(progress.days[0].rulePct).toBe(1);
  });

  it("rejects a non-positive duration", () => {
    expect(() => computeAttemptProgress(attempt({ durationDays: 0 }))).toThrow(/positive integer/);
    expect(() => computeAttemptProgress(attempt({ durationDays: -5 }))).toThrow(/positive integer/);
    expect(() => computeAttemptProgress(attempt({ durationDays: NaN }))).toThrow(
      /positive integer/,
    );
  });

  it("keeps counts consistent with the day list", () => {
    const dayLogs = [
      ...perfectRun(START, "2024-03-04"),
      failedDay("2024-03-05"),
      ...perfectRun("2024-03-06", "2024-03-09"),
    ];
    for (const strictMode of [true, false]) {
      for (const today of ["2024-03-01", "2024-03-05", "2024-03-10", "2024-06-01"]) {
        const progress = computeAttemptProgress(attempt({ dayLogs, strictMode }), { today });
        const counted =
          progress.passedDays +
          progress.failedDays +
          progress.pendingDays +
          progress.days.filter((d) => d.status === "void").length;
        expect(counted, `strict=${strictMode} today=${today}`).toBe(progress.days.length);
        expect(progress.completionPct).toBeGreaterThanOrEqual(0);
        expect(progress.completionPct).toBeLessThanOrEqual(1);
      }
    }
  });
});
