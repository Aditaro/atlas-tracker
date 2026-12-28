import { Bookmark } from "lucide-react";
import { LENSES, MODULES } from "@/config/modules";
import { LOCALE, addDays, addMonths, endOfMonth, endOfWeek, startOfMonth, startOfWeek, type DateString } from "./dates";

export const PERIODS = { day: "Day", week: "Week", month: "Month", year: "Year", all: "All time" } as const;
/** Where all time starts, and the day given to anything finished on a day you never said. */
export const BEGINNING: DateString = "1900-01-01";
export type PeriodKind = keyof typeof PERIODS;
type Period = { from: DateString; to: DateString; prev: DateString; next: DateString };

/** The day, Monday-start week, calendar month or year containing `anchor`, with anchors for stepping to its neighbours. All time has none. */
export function periodFor(kind: PeriodKind, anchor: DateString): Period {
  const month = startOfMonth(anchor), year = `${anchor.slice(0, 4)}-01-01`;
  switch (kind) {
    case "day": return { from: anchor, to: anchor, prev: addDays(anchor, -1), next: addDays(anchor, 1) };
    case "week": return { from: startOfWeek(anchor, 1), to: endOfWeek(anchor, 1), prev: addDays(anchor, -7), next: addDays(anchor, 7) };
    case "month": return { from: month, to: endOfMonth(anchor), prev: addMonths(month, -1), next: addMonths(month, 1) };
    case "year": return { from: year, to: `${anchor.slice(0, 4)}-12-31`, prev: addMonths(year, -12), next: addMonths(year, 12) };
    case "all": return { from: BEGINNING, to: "2999-12-31", prev: anchor, next: anchor };
  }
}

export const inHours = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60).toLocaleString(LOCALE)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`);

const lens = (key: string) => LENSES.find((l) => l.key === key)!;
/** What each count is called and the screen it comes from, best news first. */
const DONE = {
  goals: ["Goals reached", lens("goals")],
  projects: ["Projects finished", MODULES.projects],
  challenges: ["Challenges finished", lens("challenges")],
  habits: ["Habits done", MODULES.habits],
  challengeDays: ["Challenge days passed", lens("challenges")],
  tasks: ["Tasks finished", MODULES.tasks],
  workouts: ["Workouts", MODULES.fitness],
  records: ["Personal bests", MODULES.fitness],
  focus: ["Time focused", MODULES.study],
  meditation: ["Time meditating", MODULES.meditation],
  hobbies: ["Hobby sessions", MODULES.hobbies],
  problems: ["Practice problems", MODULES.practice],
  food: ["Days you logged food", MODULES.food],
  notes: ["Notes written", MODULES.notes],
  media: ["Watched, read or played", MODULES.media],
  photos: ["Photos taken", MODULES.photos],
  voice: ["Voice notes", MODULES.voice],
  ideas: ["Ideas saved", MODULES.ideas],
  kept: ["Added to your lists", { href: "/notes/lists", icon: Bookmark }],
} as const;
export type DoneCounts = Record<keyof typeof DONE, number>;

/** Everything done at least once. What didn't happen isn't mentioned. Focus and meditation are minutes. */
export const doneList = (counts: DoneCounts) =>
  (Object.keys(DONE) as (keyof DoneCounts)[]).filter((key) => counts[key] > 0).map((key) => {
    const [label, { href, icon }] = DONE[key];
    return { key, label, href, icon, value: key === "focus" || key === "meditation" ? inHours(counts[key]) : counts[key].toLocaleString(LOCALE) };
  });

type MoodSplit = { withAvg: number; withoutAvg: number; withDays: number; withoutDays: number };

/**
 * Average mood on days with an activity vs days without it, over days that have
 * a mood. Null unless BOTH sides have at least `min` days: a gap built on one or
 * two days is noise, and this is correlation, never a cause.
 */
export function moodSplit(mood: ReadonlyMap<DateString, number>, activeDays: ReadonlySet<DateString>, min = 3): MoodSplit | null {
  const a: number[] = [];
  const b: number[] = [];
  for (const [day, m] of mood) (activeDays.has(day) ? a : b).push(m);
  if (a.length < min || b.length < min) return null;
  const avg = (xs: number[]) => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10;
  return { withAvg: avg(a), withoutAvg: avg(b), withDays: a.length, withoutDays: b.length };
}

/** Counts of items grouped by a key, largest first (ties alphabetical), blanks dropped. */
export function tally(values: readonly (string | null | undefined)[]): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    const k = v?.trim().toLowerCase();
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => ({ key, count })).sort((x, y) => y.count - x.count || x.key.localeCompare(y.key));
}
