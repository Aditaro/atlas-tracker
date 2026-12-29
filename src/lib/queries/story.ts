import "server-only";

import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { STORIES } from "@/content/story";
import { db } from "@/db";
import { habitLogs, habits, storySteps, userPreferences, users } from "@/db/schema";
import { diffDays, eachDay, type DateString } from "@/lib/dates";
import { readSchedule } from "@/lib/queries/habits";
import { getLoggedKinds } from "@/lib/queries/home";
import { getDaysOff } from "@/lib/queries/rest";
import { arcOf, CHAPTERS_PER_ARC, endsArc, fight, habitShare, nextUp, type Fight, type Next, type StoryDay } from "@/lib/story/rules";
import { isStory, type Boss, type Chapter, type StoryId } from "@/lib/story/types";
import { isDue } from "@/lib/streaks";

/** What each day since `from` held. Which habits were due only matters in a fight. Kept in step with `getTodayHabits`, which shows the same for today alone. */
async function getStoryDays(userId: string, from: DateString, today: DateString, fighting: boolean): Promise<{ days: StoryDay[]; rested: boolean }> {
  const byDate = new Map((await getLoggedKinds(userId, from, today)).map((k) => [k.date, k])), rested = byDate.get(today)?.rested ?? false;
  if (!fighting) return { rested, days: eachDay(from, today).map((date) => { const d = byDate.get(date); return { date, others: d?.others ?? 0, habits: null, logged: !!d && (d.others > 0 || d.habit) }; }) };
  const rows = await db.select({ id: habits.id, archived: habits.archived, schedule: habits.scheduleJson, target: habits.targetValue, from: sql<DateString>`(${habits.createdAt} at time zone ${users.timezone})::date::text` })
    .from(habits).innerJoin(users, eq(users.id, habits.userId)).where(and(eq(habits.userId, userId), eq(habits.kind, "build")));
  const logs = rows.length ? await db.select({ habitId: habitLogs.habitId, date: habitLogs.date, value: habitLogs.value }).from(habitLogs)
    .where(and(inArray(habitLogs.habitId, rows.map((r) => r.id)), gte(habitLogs.date, from))) : [];
  const off = await getDaysOff(userId), done = new Map(logs.map((l) => [`${l.habitId} ${l.date}`, l.value ?? 1]));
  const days = eachDay(from, today).map((date) => {
    const others = byDate.get(date)?.others ?? 0;
    // Archiving a habit keeps what it did on the days before.
    const states = rows.filter((r) => !r.archived || date < today).map((r) => {
      const value = done.get(`${r.id} ${date}`) ?? 0, plan = readSchedule(r.schedule);
      return { value, progress: Math.min(1, value / (r.target || 1)), due: !r.archived && r.from <= date && isDue(plan, date) && !off(r.id).has(date) };
    });
    return { date, others, habits: habitShare(states), logged: others > 0 || states.some((s) => s.value > 0) };
  });
  return { days, rested };
}

export type StoryNow = {
  id: StoryId;
  /** The latest chapter opened, counted from 1. */
  step: number;
  openedOn: DateString; won: boolean;
  next: Next;
  /** The boss of this arc, once its last chapter is open. `others` counts what you logged today besides habits. */
  boss: (Boss & { fight: Fight; others: number }) | null;
  /** You haven't logged for a while, or you are resting today. */
  mood: "away" | "rest" | null;
};

/** Which story you follow and the chapter you are on. `story` is null until you choose, and "off" if you'd rather not. */
export async function getPlace(userId: string) {
  const [row] = await db.select({ story: userPreferences.story, step: storySteps.step, openedOn: storySteps.openedOn, wonOn: storySteps.wonOn }).from(userPreferences)
    .leftJoin(storySteps, and(eq(storySteps.userId, userPreferences.userId), eq(storySteps.story, userPreferences.story)))
    .where(eq(userPreferences.userId, userId)).orderBy(sql`${storySteps.step} desc nulls last`).limit(1);
  const story = row?.story;
  return isStory(story) && row.step && row.openedOn ? { story, at: { id: story, step: row.step, openedOn: row.openedOn, won: !!row.wonOn } } : { story: story === "off" ? "off" as const : null, at: null };
}

/** The same, with what today brings: the next chapter, or the fight. */
export async function getStory(userId: string, today: DateString): Promise<{ story: StoryId | "off" | null; now: StoryNow | null }> {
  const { story, at } = await getPlace(userId);
  if (!at) return { story, now: null };
  const { step, openedOn, won } = at, total = STORIES[at.id].arcs.length * CHAPTERS_PER_ARC;
  const { days, rested } = await getStoryDays(userId, openedOn, today, endsArc(step) && !won);
  const last = days.findLast((d) => d.logged)?.date ?? openedOn, now = days.at(-1) ?? null;
  return { story, now: {
    id: at.id, step, openedOn, won,
    next: nextUp({ step, total, won, openedOn, today, logged: days.filter((d) => d.logged).length }),
    boss: endsArc(step) ? { ...STORIES[at.id].arcs[arcOf(step)].boss, fight: fight(days, today, arcOf(step)), others: now?.others ?? 0 } : null,
    mood: now?.logged ? null : rested ? "rest" : diffDays(today, last) > AWAY ? "away" : null,
  } };
}
/** Days with nothing logged before the story says something about it. */
const AWAY = 4;

/** The arc and chapter a step is in. Neither, past the last one written. */
export function sceneAt(id: StoryId, step: number) {
  const arc = STORIES[id].arcs.at(arcOf(step));
  return { arc, chapter: arc?.chapters[(step - 1) % CHAPTERS_PER_ARC] };
}

/** The chapters you have opened, and the last scene of each boss you beat. */
export async function getOpened(userId: string, id: StoryId): Promise<{ step: number; arc: string; chapter: Chapter; boss: Boss | null }[]> {
  const rows = await db.select({ step: storySteps.step, wonOn: storySteps.wonOn }).from(storySteps)
    .where(and(eq(storySteps.userId, userId), eq(storySteps.story, id))).orderBy(asc(storySteps.step));
  return rows.flatMap(({ step, wonOn }) => {
    const { arc, chapter } = sceneAt(id, step);
    return arc && chapter ? [{ step, arc: arc.name, chapter, boss: wonOn ? arc.boss : null }] : [];
  });
}

/** How far you are in each story, for the page where you choose. */
export async function getStoryPlaces(userId: string): Promise<Partial<Record<StoryId, number>>> {
  const rows = await db.select({ story: storySteps.story, step: sql<number>`max(${storySteps.step})::int` }).from(storySteps).where(eq(storySteps.userId, userId)).groupBy(storySteps.story);
  return Object.fromEntries(rows.map((r) => [r.story, r.step]));
}
