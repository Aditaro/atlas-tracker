import { afterEach, describe, expect, it } from "vitest";

import { addDays, eachDay } from "./dates";
import {
  type HabitLog,
  type HabitSchedule,
  computeStreaks,
  isScheduled,
} from "./streaks";

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

const DAILY: HabitSchedule = { kind: "daily" };
/** Mon / Wed / Fri. */
const MWF: HabitSchedule = { kind: "weekdays", weekdays: [1, 3, 5] };
/** Weekdays only. */
const WEEKDAYS: HabitSchedule = { kind: "weekdays", weekdays: [1, 2, 3, 4, 5] };

const logs = (...dates: string[]): HabitLog[] => dates.map((date) => ({ date }));

/** Inclusive run of daily logs. */
const run = (from: string, to: string): HabitLog[] =>
  eachDay(from, to).map((date) => ({ date }));

const statusOn = (result: { days: { date: string; status: string }[] }, date: string) =>
  result.days.find((d) => d.date === date)?.status;

describe("daily schedule — current streak", () => {
  it("counts a run ending today", () => {
    const result = computeStreaks(DAILY, run("2024-03-01", "2024-03-10"), {
      today: "2024-03-10",
    });
    expect(result.currentStreak).toBe(10);
    expect(result.completedToday).toBe(true);
    expect(result.dueToday).toBe(false);
  });

  it("stays alive when today is scheduled but not yet logged", () => {
    // The streak ended yesterday and today is still open: it is *not* broken.
    // A naive implementation that starts counting at today reports 0 here.
    const result = computeStreaks(DAILY, run("2024-03-01", "2024-03-09"), {
      today: "2024-03-10",
    });
    expect(result.currentStreak).toBe(9);
    expect(result.dueToday).toBe(true);
    expect(result.completedToday).toBe(false);
    expect(statusOn(result, "2024-03-10")).toBe("pending");
  });

  it("breaks once the missed day is in the past", () => {
    // Same logs as above, one day later: yesterday is now a real miss.
    const result = computeStreaks(DAILY, run("2024-03-01", "2024-03-09"), {
      today: "2024-03-11",
    });
    expect(result.currentStreak).toBe(0);
    expect(result.longestStreak).toBe(9);
    expect(statusOn(result, "2024-03-10")).toBe("missed");
  });

  it("distinguishes a streak ending today from one ending yesterday", () => {
    const endingToday = computeStreaks(DAILY, run("2024-03-05", "2024-03-10"), {
      today: "2024-03-10",
    });
    const endingYesterday = computeStreaks(DAILY, run("2024-03-05", "2024-03-09"), {
      today: "2024-03-10",
    });
    expect(endingToday.currentStreak).toBe(6);
    expect(endingYesterday.currentStreak).toBe(5);
    // Both are alive; only the count differs.
    expect(endingToday.dueToday).toBe(false);
    expect(endingYesterday.dueToday).toBe(true);
  });

  it("handles a gap in the middle", () => {
    const habitLogs = [...run("2024-03-01", "2024-03-04"), ...run("2024-03-07", "2024-03-10")];
    const result = computeStreaks(DAILY, habitLogs, { today: "2024-03-10" });
    expect(result.currentStreak).toBe(4);
    expect(result.longestStreak).toBe(4);
    expect(statusOn(result, "2024-03-05")).toBe("missed");
    expect(statusOn(result, "2024-03-06")).toBe("missed");
  });

  it("picks up a backfilled day that bridges two runs", () => {
    const before = computeStreaks(
      DAILY,
      [...run("2024-03-01", "2024-03-04"), ...run("2024-03-06", "2024-03-10")],
      { today: "2024-03-10" },
    );
    expect(before.currentStreak).toBe(5);

    // Backfill the one missing day — the streak must recompute to the full run.
    const after = computeStreaks(DAILY, run("2024-03-01", "2024-03-10"), {
      today: "2024-03-10",
    });
    expect(after.currentStreak).toBe(10);
    expect(after.longestStreak).toBe(10);
  });

  it("is order- and duplicate-insensitive", () => {
    const shuffled = logs("2024-03-09", "2024-03-07", "2024-03-10", "2024-03-08", "2024-03-08");
    const result = computeStreaks(DAILY, shuffled, { today: "2024-03-10" });
    expect(result.currentStreak).toBe(4);
  });

  it("returns zeros with no logs at all", () => {
    const result = computeStreaks(DAILY, [], { today: "2024-03-10" });
    expect(result.currentStreak).toBe(0);
    expect(result.longestStreak).toBe(0);
    expect(result.completionRate).toBe(0);
    expect(result.lastCompletedDate).toBeNull();
    expect(result.dueToday).toBe(true);
    expect(result.days.length).toBeGreaterThan(0);
  });

  it("handles a single log today and a single log long ago", () => {
    expect(
      computeStreaks(DAILY, logs("2024-03-10"), { today: "2024-03-10" }).currentStreak,
    ).toBe(1);
    const stale = computeStreaks(DAILY, logs("2024-01-01"), { today: "2024-03-10" });
    expect(stale.currentStreak).toBe(0);
    expect(stale.longestStreak).toBe(1);
    expect(stale.lastCompletedDate).toBe("2024-01-01");
  });

  it("does not let a single missed yesterday erase the longest streak", () => {
    const result = computeStreaks(DAILY, run("2024-02-01", "2024-03-09"), {
      today: "2024-03-11",
    });
    expect(result.currentStreak).toBe(0);
    expect(result.longestStreak).toBe(38);
  });

  it("counts month and year boundaries as ordinary days", () => {
    const result = computeStreaks(DAILY, run("2023-12-28", "2024-01-03"), {
      today: "2024-01-03",
    });
    expect(result.currentStreak).toBe(7);
  });

  it("crosses a leap day", () => {
    const result = computeStreaks(DAILY, run("2024-02-27", "2024-03-02"), {
      today: "2024-03-02",
    });
    expect(result.currentStreak).toBe(5); // 27, 28, 29, 1, 2
  });
});

describe("weekday schedule", () => {
  it("does not break on unscheduled days", () => {
    // Mon/Wed/Fri: the weekend and Tue/Thu must be invisible to the streak.
    const mwfLogs = logs(
      "2024-03-04", // Mon
      "2024-03-06", // Wed
      "2024-03-08", // Fri
      "2024-03-11", // Mon
      "2024-03-13", // Wed
    );
    const result = computeStreaks(MWF, mwfLogs, { today: "2024-03-13" });
    expect(result.currentStreak).toBe(5);
    expect(statusOn(result, "2024-03-05")).toBe("not_scheduled"); // Tue
    expect(statusOn(result, "2024-03-09")).toBe("not_scheduled"); // Sat
    expect(statusOn(result, "2024-03-10")).toBe("not_scheduled"); // Sun
  });

  it("breaks when a scheduled day is missed", () => {
    const result = computeStreaks(
      MWF,
      logs("2024-03-04", "2024-03-06", "2024-03-11", "2024-03-13"),
      { today: "2024-03-13" },
    );
    expect(result.currentStreak).toBe(2); // Mon 11 + Wed 13
    expect(result.longestStreak).toBe(2);
    expect(statusOn(result, "2024-03-08")).toBe("missed"); // skipped Friday
  });

  it("stays alive over a weekend when the habit is weekdays-only", () => {
    // Logged through Friday; it is now Sunday. Sat/Sun aren't scheduled, so
    // nothing has been missed and the streak is intact.
    const result = computeStreaks(WEEKDAYS, run("2024-03-04", "2024-03-08"), {
      today: "2024-03-10",
    });
    expect(result.currentStreak).toBe(5);
    expect(result.dueToday).toBe(false);
  });

  it("ignores logs on unscheduled days for the streak but keeps them visible", () => {
    const result = computeStreaks(MWF, logs("2024-03-04", "2024-03-05", "2024-03-06"), {
      today: "2024-03-06",
    });
    expect(result.currentStreak).toBe(2); // Mon + Wed; Tuesday is a bonus
    expect(statusOn(result, "2024-03-05")).toBe("completed");
    expect(result.days.find((d) => d.date === "2024-03-05")?.scheduled).toBe(false);
  });

  it("computes completion rate over scheduled days only", () => {
    // Mon 4 – Fri 8 window, weekdays schedule, 3 of 5 done, today is Friday
    // and still open so it is excluded from the denominator.
    const result = computeStreaks(WEEKDAYS, logs("2024-03-04", "2024-03-05", "2024-03-07"), {
      today: "2024-03-08",
      from: "2024-03-04",
      to: "2024-03-08",
    });
    expect(result.scheduledCount).toBe(4);
    expect(result.completedCount).toBe(3);
    expect(result.completionRate).toBeCloseTo(0.75);
  });

  it("rejects nonsense weekday numbers", () => {
    expect(() => isScheduled({ kind: "weekdays", weekdays: [7] }, "2024-03-04")).toThrow();
    expect(() => isScheduled({ kind: "weekdays", weekdays: [1.5] }, "2024-03-04")).toThrow();
  });
});

describe("timezone safety", () => {
  const TIMEZONES = [
    "UTC",
    "America/Los_Angeles",
    "America/New_York",
    "Pacific/Midway",
    "Asia/Kolkata",
    "Pacific/Kiritimati",
    "Australia/Sydney",
  ];

  it("gives identical results in every host timezone", () => {
    // 2024-03-10 is a Sunday, and 2024-03-11 a Monday, worldwide. An
    // implementation that does `new Date('2024-03-11').getDay()` sees Sunday
    // west of UTC and silently drops the Monday from a Mon/Wed/Fri schedule.
    const habitLogs = logs("2024-03-04", "2024-03-06", "2024-03-08", "2024-03-11");
    const results = TIMEZONES.map((tz) => {
      process.env.TZ = tz;
      const result = computeStreaks(MWF, habitLogs, { today: "2024-03-11" });
      return {
        tz,
        current: result.currentStreak,
        longest: result.longestStreak,
        statuses: result.days.map((d) => `${d.date}:${d.status}`).join(","),
      };
    });
    for (const result of results) {
      expect(result.current, `current streak in ${result.tz}`).toBe(4);
      expect(result.longest, `longest streak in ${result.tz}`).toBe(4);
    }
    expect(new Set(results.map((r) => r.statuses)).size).toBe(1);
  });

  it("does not shift the DST-transition day into the wrong bucket", () => {
    for (const tz of TIMEZONES) {
      process.env.TZ = tz;
      // 2024-03-10 (US spring forward) and 2024-11-03 (fall back).
      const spring = computeStreaks(DAILY, run("2024-03-08", "2024-03-12"), {
        today: "2024-03-12",
      });
      expect(spring.currentStreak, `spring forward in ${tz}`).toBe(5);
      const autumn = computeStreaks(DAILY, run("2024-11-01", "2024-11-05"), {
        today: "2024-11-05",
      });
      expect(autumn.currentStreak, `fall back in ${tz}`).toBe(5);
    }
  });
});

describe("target values", () => {
  it("only counts days that meet the target", () => {
    const habitLogs: HabitLog[] = [
      { date: "2024-03-08", value: 3 },
      { date: "2024-03-09", value: 1 },
      { date: "2024-03-10", value: 5 },
    ];
    const result = computeStreaks(DAILY, habitLogs, { today: "2024-03-10", targetValue: 3 });
    expect(result.currentStreak).toBe(1);
    expect(statusOn(result, "2024-03-09")).toBe("missed");
  });

  it("accumulates several logs on one day towards the target", () => {
    const habitLogs: HabitLog[] = [
      { date: "2024-03-10", value: 1 },
      { date: "2024-03-10", value: 2 },
    ];
    const result = computeStreaks(DAILY, habitLogs, { today: "2024-03-10", targetValue: 3 });
    expect(result.currentStreak).toBe(1);
  });
});

describe("startDate", () => {
  it("does not count days before the habit existed", () => {
    const result = computeStreaks(DAILY, run("2024-03-05", "2024-03-10"), {
      today: "2024-03-10",
      startDate: "2024-03-05",
      from: "2024-03-01",
    });
    expect(result.currentStreak).toBe(6);
    expect(statusOn(result, "2024-03-03")).toBe("before_start");
    expect(result.scheduledCount).toBe(6);
  });
});

describe("heatmap day cells", () => {
  it("fills every day in the window, ascending, with no gaps", () => {
    const result = computeStreaks(DAILY, logs("2024-03-05"), {
      today: "2024-03-10",
      from: "2024-03-01",
      to: "2024-03-10",
    });
    expect(result.days).toHaveLength(10);
    expect(result.days[0].date).toBe("2024-03-01");
    expect(result.days[9].date).toBe("2024-03-10");
    expect(result.days.map((d) => d.date)).toEqual(eachDay("2024-03-01", "2024-03-10"));
  });

  it("marks days after today as future, never missed", () => {
    const result = computeStreaks(DAILY, run("2024-03-01", "2024-03-05"), {
      today: "2024-03-05",
      from: "2024-03-01",
      to: "2024-03-12",
    });
    expect(statusOn(result, "2024-03-06")).toBe("future");
    expect(statusOn(result, "2024-03-12")).toBe("future");
    expect(result.days.some((d) => d.status === "missed")).toBe(false);
  });

  it("carries the logged value on each cell", () => {
    const result = computeStreaks(DAILY, [{ date: "2024-03-10", value: 42 }], {
      today: "2024-03-10",
      from: "2024-03-09",
    });
    expect(result.days.find((d) => d.date === "2024-03-10")?.value).toBe(42);
    expect(result.days.find((d) => d.date === "2024-03-09")?.value).toBe(0);
  });

  it("caps the window so a very old log cannot generate unbounded cells", () => {
    const result = computeStreaks(DAILY, logs("1990-01-01"), {
      today: "2024-03-10",
      maxDays: 30,
    });
    expect(result.days).toHaveLength(30);
    expect(result.days[29].date).toBe("2024-03-10");
  });

  it("defaults to a rolling year ending today", () => {
    const result = computeStreaks(DAILY, logs("2024-03-10"), { today: "2024-03-10" });
    expect(result.days).toHaveLength(365);
    expect(result.days[0].date).toBe("2023-03-12");
  });
});

describe("N-times-per-week schedule", () => {
  const THRICE: HabitSchedule = { kind: "times_per_week", timesPerWeek: 3 };

  it("counts consecutive satisfied weeks, in weeks", () => {
    // Three logs in each of three consecutive Mon-start weeks.
    const habitLogs = logs(
      "2024-02-26",
      "2024-02-28",
      "2024-03-01", // week of Feb 26
      "2024-03-04",
      "2024-03-06",
      "2024-03-08", // week of Mar 4
      "2024-03-11",
      "2024-03-13",
      "2024-03-15", // week of Mar 11
    );
    const result = computeStreaks(THRICE, habitLogs, { today: "2024-03-15" });
    expect(result.unit).toBe("week");
    expect(result.currentStreak).toBe(3);
    expect(result.longestStreak).toBe(3);
  });

  it("does not break the streak on days with no log", () => {
    // Tue/Thu/Sat of one week: four unlogged days that must not count as misses.
    const result = computeStreaks(THRICE, logs("2024-03-05", "2024-03-07", "2024-03-09"), {
      today: "2024-03-10",
    });
    expect(result.currentStreak).toBe(1);
    expect(statusOn(result, "2024-03-06")).toBe("not_scheduled");
    expect(statusOn(result, "2024-03-08")).toBe("not_scheduled");
  });

  it("keeps the current week alive until it is over", () => {
    // Only one of three done, but it is Tuesday — there is still time.
    const result = computeStreaks(
      THRICE,
      [...logs("2024-03-04", "2024-03-06", "2024-03-08"), ...logs("2024-03-11")],
      { today: "2024-03-12" },
    );
    expect(result.currentStreak).toBe(1); // last week counted, this week pending
    expect(result.dueToday).toBe(true);
    expect(statusOn(result, "2024-03-12")).toBe("pending");
  });

  it("breaks when a finished week fell short", () => {
    const habitLogs = logs(
      "2024-02-26",
      "2024-02-28",
      "2024-03-01", // full week
      "2024-03-04",
      "2024-03-06", // only two — short
      "2024-03-11",
      "2024-03-13",
      "2024-03-15", // full week
    );
    const result = computeStreaks(THRICE, habitLogs, { today: "2024-03-17" });
    expect(result.currentStreak).toBe(1);
    expect(result.longestStreak).toBe(1);
    expect(statusOn(result, "2024-03-05")).toBe("missed");
  });

  it("reports a completion rate against the weekly quota", () => {
    // Two full weeks (3/3) and one short week (2/3) = 8/9.
    const habitLogs = logs(
      "2024-02-26",
      "2024-02-28",
      "2024-03-01",
      "2024-03-04",
      "2024-03-06",
      "2024-03-11",
      "2024-03-13",
      "2024-03-15",
    );
    const result = computeStreaks(THRICE, habitLogs, { today: "2024-03-17" });
    expect(result.scheduledCount).toBe(9);
    expect(result.completedCount).toBe(8);
    expect(result.completionRate).toBeCloseTo(8 / 9);
  });

  it("respects a Sunday week start", () => {
    const sundayWeeks: HabitSchedule = {
      kind: "times_per_week",
      timesPerWeek: 2,
      weekStartsOn: 0,
    };
    // Sun 2024-03-10 and Mon 2024-03-11 are in the same Sunday-start week
    // but different Monday-start weeks.
    const habitLogs = logs("2024-03-10", "2024-03-11");
    expect(computeStreaks(sundayWeeks, habitLogs, { today: "2024-03-16" }).currentStreak).toBe(1);
    const mondayWeeks: HabitSchedule = { kind: "times_per_week", timesPerWeek: 2 };
    expect(computeStreaks(mondayWeeks, habitLogs, { today: "2024-03-16" }).currentStreak).toBe(0);
  });

  it("returns zeros with no logs", () => {
    const result = computeStreaks(THRICE, [], { today: "2024-03-10" });
    expect(result.currentStreak).toBe(0);
    expect(result.longestStreak).toBe(0);
    expect(result.completionRate).toBe(0);
  });

  it("rejects a non-positive quota", () => {
    expect(() =>
      computeStreaks({ kind: "times_per_week", timesPerWeek: 0 }, logs("2024-03-10"), {
        today: "2024-03-10",
      }),
    ).toThrow(/positive/);
  });
});

describe("invariants", () => {
  it("never reports a current streak longer than the longest", () => {
    const cases: HabitLog[][] = [
      [],
      logs("2024-03-10"),
      run("2024-03-01", "2024-03-10"),
      [...run("2024-03-01", "2024-03-03"), ...run("2024-03-07", "2024-03-10")],
    ];
    for (const schedule of [DAILY, MWF, WEEKDAYS]) {
      for (const habitLogs of cases) {
        for (const today of ["2024-03-10", "2024-03-11", "2024-03-15"]) {
          const result = computeStreaks(schedule, habitLogs, { today });
          expect(result.currentStreak).toBeLessThanOrEqual(result.longestStreak);
          expect(result.completionRate).toBeGreaterThanOrEqual(0);
          expect(result.completionRate).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("grows the streak by exactly one when today is logged", () => {
    const base = run("2024-03-01", "2024-03-09");
    const withoutToday = computeStreaks(DAILY, base, { today: "2024-03-10" });
    const withToday = computeStreaks(DAILY, [...base, { date: "2024-03-10" }], {
      today: "2024-03-10",
    });
    expect(withToday.currentStreak).toBe(withoutToday.currentStreak + 1);
  });

  it("uses the host's today when none is supplied", () => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, "0")}-${`${today.getDate()}`.padStart(2, "0")}`;
    const result = computeStreaks(DAILY, [{ date: iso }, { date: addDays(iso, -1) }]);
    expect(result.currentStreak).toBe(2);
  });
});

describe("days off", () => {
  const today = "2024-03-10";
  it("a rested or covered day carries the streak without adding to it", () => {
    const logs = ["2024-03-07", "2024-03-08", "2024-03-10"].map((date) => ({ date }));
    expect(computeStreaks(DAILY, logs, { today }).currentStreak).toBe(1);
    const off = computeStreaks(DAILY, logs, { today, skips: new Set(["2024-03-09"]) });
    expect(off.currentStreak).toBe(3);
    expect(off.longestStreak).toBe(3);
    expect(off.days.find((d) => d.date === "2024-03-09")!.status).toBe("not_scheduled");
  });
  it("still counts a day off that was done anyway, and asks nothing of today", () => {
    expect(computeStreaks(DAILY, [{ date: "2024-03-09" }], { today, skips: new Set(["2024-03-09", today]) })).toMatchObject({ currentStreak: 1, dueToday: false });
  });
  it("asks less of a week with days off, and nothing of a week away", () => {
    const four: HabitSchedule = { kind: "times_per_week", timesPerWeek: 4 };
    // Weeks from Monday: 19 Feb met, 26 Feb away, 4 March three times with three days off.
    const logs = ["2024-02-19", "2024-02-20", "2024-02-21", "2024-02-22", "2024-03-04", "2024-03-05", "2024-03-06"].map((date) => ({ date }));
    const skips = new Set([...eachDay("2024-02-26", "2024-03-03"), "2024-03-08", "2024-03-09", "2024-03-10"]);
    expect(computeStreaks(four, logs, { today }).currentStreak).toBe(0);
    const off = computeStreaks(four, logs, { today, skips });
    expect(off.currentStreak).toBe(2);
    expect(off.completionRate).toBe(1);
  });
});
