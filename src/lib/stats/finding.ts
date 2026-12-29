/** What fifteen weeks of days say, in one sentence. Browser-portable, and quiet when it can't be sure. */
import { addDays, dayOfWeek, startOfWeek, type DateString } from "@/lib/dates";
import { ratio } from "./shared";

/** Habits due on one day, and how many were done. */
export type HabitDay = { date: DateString; due: number; done: number };
export type Finding = { says: string; because: string };

type HabitCells = { kind: "build" | "break"; streakUnit: "day" | "week"; recent: readonly { date: DateString; status: string; scheduled: boolean }[] };

/** Each finished day with habits due. "Three times a week" has no day of its own, and today isn't over, so neither counts. */
export function habitDays(habits: readonly HabitCells[], today: DateString): HabitDay[] {
  const days = new Map<DateString, HabitDay>();
  for (const h of habits) {
    if (h.kind === "break" || h.streakUnit === "week") continue;
    for (const { date, status, scheduled } of h.recent) {
      if (!scheduled || date >= today) continue;
      const day = days.get(date) ?? { date, due: 0, done: 0 };
      day.due++;
      if (status === "completed") day.done++;
      days.set(date, day);
    }
  }
  return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** The same days by week, oldest first. */
export function habitWeeks(days: readonly HabitDay[]): { week: DateString; due: number; done: number }[] {
  const weeks = new Map<DateString, { week: DateString; due: number; done: number }>();
  for (const d of days) {
    const week = startOfWeek(d.date), w = weeks.get(week) ?? { week, due: 0, done: 0 };
    weeks.set(week, { week, due: w.due + d.due, done: w.done + d.done });
  }
  return [...weeks.values()];
}

/** Fewer days than this on either side is an anecdote. */
const ENOUGH_DAYS = 8;
/** Standard errors between the two sides. High, because the strongest of ten looks is picked and days in a row are alike. */
const SURE = 3;

const mean = (xs: readonly number[]) => ratio(xs.reduce((a, b) => a + b, 0), xs.length);
const spread = (xs: readonly number[]) => { const m = mean(xs); return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1) / xs.length; };

/** How surely `a` differs from `b` (Welch's t), or 0 when there are too few days or the gap is too small to matter. */
function apart(a: readonly number[], b: readonly number[], matters: number) {
  if (a.length < ENOUGH_DAYS || b.length < ENOUGH_DAYS) return 0;
  const gap = mean(a) - mean(b);
  return Math.abs(gap) < matters ? 0 : gap / Math.sqrt(Math.max(spread(a) + spread(b), 1e-6));
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pct = (xs: readonly number[]) => `${Math.round(mean(xs) * 100)}%`;
const outOf5 = (xs: readonly number[]) => (Math.round(mean(xs) * 10) / 10).toString();

/** The strongest thing that is true, or nothing. */
export function findSomething({ habits, mood, workouts, today }: { habits: readonly HabitDay[]; mood: ReadonlyMap<DateString, number>; workouts: ReadonlySet<DateString>; today: DateString }): Finding | null {
  const split = (is: (d: HabitDay) => boolean) => {
    const yes: number[] = [], no: number[] = [];
    for (const d of habits) if (d.due > 0) (is(d) ? yes : no).push(d.done / d.due);
    return { yes, no, sure: apart(yes, no, 0.1) };
  };
  const found: (Finding & { sure: number })[] = [];

  const week = split((d) => dayOfWeek(d.date) % 6 !== 0);
  found.push({ sure: week.sure, says: `You keep more habits ${week.sure > 0 ? "on weekdays" : "at weekends"}`, because: `${pct(week.yes)} on weekdays, ${pct(week.no)} at weekends.` });

  WEEKDAYS.forEach((name, i) => {
    const day = split((d) => dayOfWeek(d.date) === i);
    found.push({ sure: day.sure, says: `${name} is your ${day.sure > 0 ? "best" : "hardest"} day for habits`, because: `${pct(day.yes)} on ${name}s, ${pct(day.no)} on other days.` });
  });

  const monthAgo = addDays(today, -30), lately = split((d) => d.date >= monthAgo);
  found.push({ sure: lately.sure, says: `You keep ${lately.sure > 0 ? "more" : "fewer"} habits than you did`, because: `${pct(lately.yes)} in the last 30 days, ${pct(lately.no)} in the weeks before.` });

  const trained: number[] = [], rested: number[] = [];
  for (const [date, m] of mood) (workouts.has(date) ? trained : rested).push(m);
  const better = apart(trained, rested, 0.4);
  found.push({ sure: better, says: `Your mood is ${better > 0 ? "higher" : "lower"} on days you work out`, because: `${outOf5(trained)} out of 5, and ${outOf5(rested)} on other days. That's what went together, not what caused what.` });

  const best = found.reduce((a, b) => (Math.abs(b.sure) > Math.abs(a.sure) ? b : a));
  return Math.abs(best.sure) >= SURE ? { says: best.says, because: best.because } : null;
}
