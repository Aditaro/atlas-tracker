import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, eachDay } from "@/lib/dates";
import { findSomething, habitDays, habitWeeks, type HabitDay } from "./finding";

const today = "2026-12-29", days = eachDay(addDays(today, -104), addDays(today, -1));
/** Ten habits a day. `done` says how many; a little wobble so no side is perfectly even. */
const made = (done: (date: string) => number, from = days): HabitDay[] => from.map((date, i) => ({ date, due: 10, done: done(date) + (i % 3) - 1 }));
const find = (habits: HabitDay[], mood = new Map<string, number>(), workouts = new Set<string>()) => findSomething({ habits, mood, workouts, today });

describe("findSomething", () => {
  it("says nothing with too little data, or nothing to say", () => {
    expect(find([])).toBeNull();
    expect(find(made((d) => (dayOfWeek(d) % 6 ? 9 : 2), days.slice(-14)))).toBeNull();
    expect(find(made(() => 6))).toBeNull();
    expect(find(made((d) => (dayOfWeek(d) % 6 ? 6.5 : 6)))).toBeNull(); // a gap too small to matter
  });
  it("sees weekdays, and weekends, the right way round", () => {
    expect(find(made((d) => (dayOfWeek(d) % 6 ? 8 : 4)))).toMatchObject({ says: "You keep more habits on weekdays", because: expect.stringMatching(/^80% on weekdays, 40% at weekends/) });
    expect(find(made((d) => (dayOfWeek(d) % 6 ? 4 : 8)))?.says).toBe("You keep more habits at weekends");
  });
  it("sees one day apart from the rest, and a change over time", () => {
    expect(find(made((d) => (dayOfWeek(d) === 3 ? 2 : 8)))?.says).toBe("Wednesday is your hardest day for habits");
    expect(find(made((d) => (d >= addDays(today, -30) ? 8 : 4)))?.says).toBe("You keep more habits than you did");
  });
  it("compares mood only with enough days on both sides", () => {
    const mood = new Map(days.slice(-40).map((d, i) => [d, i % 2 ? 4 : 2 + (i % 4) / 4])), trained = new Set([...mood.keys()].filter((_, i) => i % 2));
    expect(find([], mood, trained)?.says).toBe("Your mood is higher on days you work out");
    expect(find([], mood, new Set([...trained].slice(0, 3)))).toBeNull();
  });
});

it("counts finished days of daily habits only, by day and by week", () => {
  const cell = (date: string, status: string, scheduled = true) => ({ date, status, scheduled });
  const list = habitDays([
    { kind: "build", streakUnit: "day", recent: [cell("2026-12-27", "completed"), cell("2026-12-28", "missed"), cell(today, "pending")] },
    { kind: "build", streakUnit: "day", recent: [cell("2026-12-27", "not_scheduled", false), cell("2026-12-28", "completed")] },
    { kind: "build", streakUnit: "week", recent: [cell("2026-12-28", "completed")] },
    { kind: "break", streakUnit: "day", recent: [cell("2026-12-28", "completed")] },
  ], today);
  expect(list).toEqual([{ date: "2026-12-27", due: 1, done: 1 }, { date: "2026-12-28", due: 2, done: 1 }]);
  expect(habitWeeks(list)).toEqual([{ week: "2026-12-21", due: 1, done: 1 }, { week: "2026-12-28", due: 2, done: 1 }]);
});
