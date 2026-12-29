/**
 * Full-screen moments: what earns one, and which you haven't seen yet. The server lists everything you hold now, and the
 * screen plays what is new to it, so a streak counts the same from a tick, the plus or an import. BROWSER-PORTABLE.
 */
import type { DateString } from "@/lib/dates";
import type { Area } from "@/lib/progress";
import type { StoryId } from "@/lib/story/types";

export type SceneName =
  | "stars" | "moon" | "gates" | "cuts" | "year" // days in a row, across Atlas
  | "mountain" | "circle" | "blade" | "branch" | "chain" // a habit: body, mind, craft, life, and one you gave up
  | "board" | "target" | "promotion" | "dominoes" | "castle" | "bar" | "shuriken" | "boss" | "chapter";

export type Moment = {
  /** What makes it itself, ending in its step where it has steps. */
  key: string;
  scene: SceneName;
  /** The number behind it, and how far up its ladder that is, from 1. Some scenes draw more the higher it goes. */
  n: number; tier: number;
  /** `big` always has a number in it: the screen counts up to it. */
  big: string; title: string; line: string;
  story?: { id: StoryId; foe: string | null };
};

/** Days in a row across Atlas: the step, what plays, and what it says. */
const DAYS: [n: number, scene: SceneName, line: string][] = [
  [7, "stars", "A star for every night."], [30, "moon", "The moon has gone all the way round with you."], [50, "gates", "Five gates, ten days between each."],
  [100, "cuts", "A hundred clean cuts."], [200, "cuts", "Every one of them counted."], [365, "year", "Once around the sun."], [500, "cuts", "Every one of them counted."],
  [730, "year", "Twice around the sun."], [1000, "cuts", "A thousand days, one at a time."],
];
/** A habit is read back two years, so its steps stop there. */
const HABIT_DAYS = [7, 21, 50, 100, 200, 365, 500, 730], HABIT_WEEKS = [4, 12, 26, 52, 104];
const COUNTS = [10, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000];

/** Whether it leads with a number alone, as in "50" or "100%", or with words, as in "Level 16". */
export const isNumber = (m: Moment) => /^\d+%?$/.test(m.big);

/** The highest step reached and its place on the ladder, or null below the first. */
function reached(n: number, steps: readonly number[]) {
  const tier = steps.filter((s) => s <= n).length;
  return tier ? { n: steps[tier - 1], tier } : null;
}

export function streakMoment(current: number): Moment | null {
  const at = reached(current, DAYS.map(([n]) => n));
  if (!at) return null;
  const [, scene, line] = DAYS[at.tier - 1];
  return { key: `streak:${at.n}`, scene, ...at, big: `${at.n}`, title: "days in a row", line };
}

const HABIT: Record<Area | "break", { scene: SceneName; line: string }> = {
  body: { scene: "mountain", line: "The climb is the same. You aren't." },
  mind: { scene: "circle", line: "One breath, one stroke." },
  craft: { scene: "blade", line: "Folded, struck, folded again." },
  life: { scene: "branch", line: "Give it days and it flowers." },
  break: { scene: "chain", line: "Link by link, and then all at once." },
};
export function habitMoment(h: { id: string; name: string; area: Area; kind: string; currentStreak: number; streakUnit: "day" | "week" }): Moment | null {
  const weekly = h.streakUnit === "week", at = reached(h.currentStreak, weekly ? HABIT_WEEKS : HABIT_DAYS);
  return at && { key: `habit:${h.id}:${at.n}`, ...HABIT[h.kind === "break" ? "break" : h.area], ...at, big: `${at.n}`, title: `${weekly ? "weeks" : "days"} ${h.kind === "break" ? "clear" : "in a row"}: ${h.name}` };
}

/** Workouts done, or problems solved. */
export function countMoment(what: "workouts" | "problems", total: number): Moment | null {
  const at = reached(total, COUNTS);
  return at && { key: `${what}:${at.n}`, ...at, big: `${at.n}`, ...(what === "workouts"
    ? { scene: "bar" as const, title: "workouts done", line: "The bar remembers every one." }
    : { scene: "shuriken" as const, title: "problems solved", line: "Thrown, and stuck." }) };
}

/** What a phone has shown: the moment, and the last day it was held. */
export type Seen = Record<string, DateString>;
/** At most this many in a row, however much happens at once. */
const AT_ONCE = 3;

const AGAIN = /^(streak|habit):/;
/** A step below one already shown on the same ladder: "habit:x:7" under "habit:x:21". Dropping back to it is not earning it. */
function below(key: string, seen: Seen) {
  const cut = key.lastIndexOf(":") + 1, step = Number(key.slice(cut));
  return Object.keys(seen).some((k) => k.startsWith(key.slice(0, cut)) && Number(k.slice(cut)) > step);
}

/**
 * What to play now, and what to remember. The first look only takes note, so nobody updating Atlas sits through a year of them.
 * One you no longer hold is forgotten the day after, so a tick undone and redone doesn't play twice, and a streak earned again does.
 * Only a streak can be earned twice: a count, a goal or a level can wobble over its line, and still plays once.
 */
export function sortOut(held: readonly Moment[], seen: Seen | null, today: DateString): { fresh: Moment[]; seen: Seen } {
  const kept = Object.fromEntries(Object.entries(seen ?? {}).filter(([key, on]) => on === today || !AGAIN.test(key)));
  const fresh = seen ? held.filter((m) => !Object.hasOwn(seen, m.key) && !below(m.key, seen)) : [];
  return { fresh: fresh.slice(0, AT_ONCE), seen: { ...kept, ...Object.fromEntries(held.map((m) => [m.key, today])) } };
}
