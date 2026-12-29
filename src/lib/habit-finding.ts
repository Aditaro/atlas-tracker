import { dayOfWeek } from "@/lib/dates";
import type { DayCell } from "@/lib/streaks";

const NAMES = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
/** Fewer than this many of a weekday says nothing about it. */
const ENOUGH = 5;
/** How far the best weekday must be ahead of the rest before it is worth saying. */
const AHEAD = 0.15;

export type HabitFinding = { says: string; because: string };

/**
 * The one thing a habit's days show: the weekday you keep it most, if one truly stands out.
 * Otherwise how often you kept it, and before a week of it there is nothing to claim yet.
 * `anyDay` is a habit with no days of its own ("three times a week"), where every day was a chance.
 */
export function habitFinding(days: readonly DayCell[], { anyDay, completed, scheduled }: { anyDay: boolean; completed: number; scheduled: number }): HabitFinding {
  const kept = Array<number>(7).fill(0), of = Array<number>(7).fill(0);
  days.forEach((d, i) => {
    const done = d.status === "completed";
    if (i === days.length - 1 && !done) return; // today isn't over
    if (!done && d.status !== "missed" && !(anyDay && d.status !== "before_start")) return;
    const w = dayOfWeek(d.date);
    of[w]++;
    if (done) kept[w]++;
  });
  const rate = (w: number) => kept[w] / of[w];
  const [best, next] = NAMES.map((_, w) => w).filter((w) => of[w] >= ENOUGH).sort((a, b) => rate(b) - rate(a));
  if (best !== undefined && next !== undefined && rate(best) > rate(next)) {
    const sum = (a: number[]) => a.reduce((n, x, w) => (w === best ? n : n + x), 0), rest = sum(kept) / sum(of);
    if (rate(best) - rest >= AHEAD) return { says: `You keep this one most on ${NAMES[best]}`, because: `${kept[best]} of ${of[best]} ${NAMES[best]} in ${Math.round(days.length / 7)} weeks, and ${Math.round(rest * 100)}% of other days` };
  }
  if (days.length < 7 || !scheduled) return { says: "Just getting started", because: "Keep going, and what your days show will be here" };
  return { says: `Kept ${completed} of the ${scheduled} times it was due`, because: "No weekday stands out yet" };
}
