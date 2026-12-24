import { addDays, compareDates, type DateString } from "./dates";

/**
 * Consecutive-day streak over a set of dated activity. The current streak stays
 * alive through today if today isn't done yet (it ends yesterday); two empty
 * days break it. Dates after `today` are ignored.
 */
export function dayStreak(dates: readonly DateString[], today: DateString): { current: number; best: number; total: number } {
  const days = [...new Set(dates.filter((d) => compareDates(d, today) <= 0))].sort(compareDates);
  let best = 0;
  let run = 0;
  let prev: DateString | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const last = days[days.length - 1];
  const alive = last === today || last === addDays(today, -1);
  return { current: alive ? run : 0, best, total: days.length };
}

/** Sessions per Monday-start week for the last `weeks` weeks, oldest first. */
export function weeklyCounts(dates: readonly DateString[], weekStarts: readonly DateString[]): number[] {
  return weekStarts.map((w) => dates.filter((d) => compareDates(d, w) >= 0 && compareDates(d, addDays(w, 6)) <= 0).length);
}
