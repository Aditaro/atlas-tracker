import { diffDays, type DateString } from "@/lib/dates";

/** How the story moves. Everything is worked out from what you logged, so there is no score to keep in step. */

export const CHAPTERS_PER_ARC = 4;
/** A chapter waits for a week, and for this many days on which you logged something. */
export const CHAPTER_GAP = 7, CHAPTER_DAYS = 4;
/** A try at a boss lasts this many days on which you did something. Rest days and days away use none. */
export const TRY_DAYS = 7;
export const BOSS_XP = 100;

/** What one day held. `habits` is how much of the due habits was done, 0 to 1, or null when none was due. `others` counts the other kinds of thing logged. */
export type StoryDay = { date: DateString; habits: number | null; others: number; logged: boolean };

export const arcOf = (step: number) => Math.floor((step - 1) / CHAPTERS_PER_ARC);
export const endsArc = (step: number) => step % CHAPTERS_PER_ARC === 0;

/** A habit counts when it was due and not rested, or when it was done anyway. */
export function habitShare(rows: { progress: number; due?: boolean }[]): number | null {
  const counted = rows.filter((r) => r.due || r.progress >= 1);
  return counted.length ? counted.reduce((sum, r) => sum + Math.min(1, r.progress), 0) / counted.length : null;
}

/** 0 to 10. Four in five habits is a full day, other things help, and showing up at all always lands something. */
export function damage({ habits, others, logged }: Omit<StoryDay, "date">): number {
  if (!logged) return 0;
  return Math.min(10, Math.max(3, Math.round(10 * Math.min(1, (habits ?? 0) / 0.8)) + 3 * others));
}

export type Fight = {
  /** Health at the start of this try, before today, and now. */
  full: number; before: number; left: number;
  /** Tries already lost, and days left in this one, today included. */
  lost: number; daysLeft: number;
};

/** The fight so far, from the days since it began. A lost try costs nothing: the boss comes back weaker. */
export function fight(days: StoryDay[], today: DateString, arc: number): Fight {
  let full = arc ? 45 : 30, left = full, used = 0, lost = 0;
  for (const day of days) {
    if (day.date >= today || !day.logged) continue;
    left = Math.max(0, left - damage(day));
    if (!left) break;
    if (++used === TRY_DAYS) { lost++; used = 0; left = full = Math.max(20, full - 10); }
  }
  const now = days.find((d) => d.date === today);
  return { full, before: left, left: Math.max(0, left - (now ? damage(now) : 0)), lost, daysLeft: TRY_DAYS - used };
}

export type Next = { state: "boss" } | { state: "ready" } | { state: "end" } | { state: "wait"; days: number; logged: number };

/** What comes after the chapter you are on. `logged` is how many days since it opened have something in them. */
export function nextUp({ step, total, won, openedOn, today, logged }: { step: number; total: number; won: boolean; openedOn: DateString; today: DateString; logged: number }): Next {
  if (endsArc(step) && !won) return { state: "boss" };
  if (step >= total) return { state: "end" };
  const days = Math.max(0, CHAPTER_GAP - diffDays(today, openedOn));
  return days || logged < CHAPTER_DAYS ? { state: "wait", days, logged: Math.min(CHAPTER_DAYS, logged) } : { state: "ready" };
}
