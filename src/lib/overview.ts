import { Bookmark } from "lucide-react";
import { lens, MODULES } from "@/config/modules";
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
    const [label, from] = DONE[key], { href, icon } = from;
    return { key, label, href, icon, family: "family" in from ? from.family : undefined, value: key === "focus" || key === "meditation" ? inHours(counts[key]) : counts[key].toLocaleString(LOCALE) };
  });

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n.toLocaleString(LOCALE)} times`);
const some = (one: string, more: string) => (n: number) => (n === 1 ? one : more.replace("#", n.toLocaleString(LOCALE)));
/** The same counts as something you did. */
const DID: Record<keyof DoneCounts, (n: number) => string> = {
  goals: some("reached a goal", "reached # goals"), projects: some("finished a project", "finished # projects"), challenges: some("finished a challenge", "finished # challenges"),
  habits: some("ticked off a habit", "ticked off # habits"), challengeDays: some("passed a challenge day", "passed # challenge days"), tasks: some("finished a task", "finished # tasks"),
  workouts: (n) => `worked out ${times(n)}`, records: some("set a personal best", "set # personal bests"), focus: (n) => `focused for ${inHours(n)}`, meditation: (n) => `meditated for ${inHours(n)}`,
  hobbies: some("had a hobby session", "had # hobby sessions"), problems: some("solved a practice problem", "solved # practice problems"), food: some("logged a day of food", "logged # days of food"),
  notes: some("wrote a note", "wrote # notes"), media: some("finished a title", "finished # titles"), photos: some("took a photo", "took # photos"), voice: some("recorded a voice note", "recorded # voice notes"),
  ideas: some("saved an idea", "saved # ideas"), kept: some("added one thing to your lists", "added # things to your lists"),
};
/** The biggest few in one sentence, or null when there was nothing. */
export function doneSentence(counts: DoneCounts, most = 3): string | null {
  const said = (Object.keys(DONE) as (keyof DoneCounts)[]).filter((key) => counts[key] > 0).slice(0, most).map((key) => DID[key](counts[key]));
  return said.length ? `You ${said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}` : said[0]}.` : null;
}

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
