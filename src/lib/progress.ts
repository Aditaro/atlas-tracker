import { levelForXp, progressToNextLevel } from "@/lib/xp";

/** The four sides of life that level up on their own. The order is the order they're shown in. */
export const AREAS = {
  body: { label: "Body", from: "Workouts, food days and habits like walking or sleep" },
  mind: { label: "Mind", from: "Focus sessions, meditation, journal, notes and habits like reading" },
  craft: { label: "Craft", from: "Practice problems, hobbies and habits like guitar or a language" },
  life: { label: "Life", from: "Tasks, challenges, goals, photos, perfect days and everything else" },
} as const;
export type Area = keyof typeof AREAS;
export const AREA_KEYS = Object.keys(AREAS) as [Area, ...Area[]];

/** The same guess the database made for habits that existed before areas did. */
export function areaFor(name: string): Area {
  if (/gym|walk|steps|run|water|sleep|workout|exercise|stretch|yoga|protein|swim|cycl/i.test(name)) return "body";
  if (/leetcode|guitar|piano|draw|code|coding|japanese|hindi|language|practi[cs]e/i.test(name)) return "craft";
  if (/read|meditat|journal|study|learn|revis/i.test(name)) return "mind";
  return "life";
}

const TITLES: [level: number, title: string][] = [
  [30, "Legend"], [25, "Paladin"], [20, "Commander"], [16, "Champion"], [12, "Banneret"], [8, "Knight"], [5, "Knight errant"], [3, "Squire"], [1, "Page"],
];
const titleAt = (level: number) => TITLES.find(([from]) => level >= from)!;
export const titleFor = (level: number) => titleAt(level)[1];
/** The level its title came at, and past the last title, every fifth level. */
export const titleSince = (level: number) => (level >= TITLES[0][0] ? Math.floor(level / 5) * 5 : titleAt(level)[0]);
/** The next title and the level it comes at, or null at the top. */
export const nextTitle = (level: number) => [...TITLES].reverse().find(([from]) => from > level) ?? null;

/** Perfect days needed for one free day. */
export const PERFECT_PER_FREE_DAY = 7;
/** How far back a free day can reach. */
export const FREE_DAY_REACH = 14;

export type Progress = {
  level: number; totalXp: number; xpIntoLevel: number; xpForLevel: number; title: string;
  areas: { area: Area; level: number; pct: number; toNext: number }[];
  /** One coin for every XP, less what you've spent. Spending never lowers a level. */
  coins: number;
  freeDays: number; perfectDays: number;
};

/** Everything shown about levels, worked out from what was earned and what was used. */
export function summarise(xp: Partial<Record<Area, number>>, used: { spent: number; freeDays: number; perfectDays: number }): Progress {
  const totalXp = AREA_KEYS.reduce((sum, a) => sum + (xp[a] ?? 0), 0);
  const p = progressToNextLevel(totalXp), level = levelForXp(totalXp);
  return {
    level, totalXp: p.totalXp, xpIntoLevel: p.xpIntoLevel, xpForLevel: p.levelSpan, title: titleFor(level),
    areas: AREA_KEYS.map((area) => { const a = progressToNextLevel(xp[area] ?? 0); return { area, level: a.level, pct: a.pct, toNext: a.xpToNextLevel }; }),
    // Deleting something that earned XP can leave you behind; that shows as none left, never as a debt.
    coins: Math.max(0, p.totalXp - used.spent),
    freeDays: Math.max(0, level - 1 + Math.floor(used.perfectDays / PERFECT_PER_FREE_DAY) - used.freeDays),
    perfectDays: used.perfectDays,
  };
}
