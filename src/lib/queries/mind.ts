import "server-only";

import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { hobbies, hobbySessions, ideas, meditationSessions, practiceProblems } from "@/db/schema";
import type { DateString } from "@/lib/dates";

export async function getIdeas(userId: string) {
  return db.select().from(ideas).where(eq(ideas.userId, userId)).orderBy(desc(ideas.updatedAt));
}

export async function getMeditations(userId: string) {
  return db.select().from(meditationSessions).where(eq(meditationSessions.userId, userId)).orderBy(desc(meditationSessions.date), desc(meditationSessions.createdAt));
}

export async function getPracticeProblems(userId: string) {
  return db.select().from(practiceProblems).where(eq(practiceProblems.userId, userId)).orderBy(desc(practiceProblems.date), desc(practiceProblems.createdAt));
}

/** Every hobby, newest first, with each time it was done since `from`, the latest first. */
export async function getHobbies(userId: string, from: DateString) {
  const list = await db.select().from(hobbies).where(eq(hobbies.userId, userId)).orderBy(desc(hobbies.createdAt));
  const sessions = list.length
    ? await db.select({ id: hobbySessions.id, hobbyId: hobbySessions.hobbyId, date: hobbySessions.date, minutes: hobbySessions.minutes, note: hobbySessions.note }).from(hobbySessions).where(and(inArray(hobbySessions.hobbyId, list.map((h) => h.id)), gte(hobbySessions.date, from))).orderBy(desc(hobbySessions.date), desc(hobbySessions.id))
    : [];
  return list.map((h) => {
    const own = sessions.filter((s) => s.hobbyId === h.id);
    return { ...h, sessions: own, dates: own.map((s) => s.date) };
  });
}
