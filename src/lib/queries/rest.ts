import "server-only";

import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { freeDays, habits, habitSkips } from "@/db/schema";
import type { DateString } from "@/lib/dates";

/** Every day each habit is let off: rested on, or covered by a free day. */
export const getDaysOff = cache(async (userId: string): Promise<(habitId: string) => ReadonlySet<DateString>> => {
  const [rested, free] = await Promise.all([
    db.select({ habitId: habitSkips.habitId, date: habitSkips.date }).from(habitSkips).innerJoin(habits, eq(habits.id, habitSkips.habitId)).where(eq(habits.userId, userId)),
    db.select({ date: freeDays.date }).from(freeDays).where(eq(freeDays.userId, userId)),
  ]);
  const covered = free.map((f) => f.date);
  const byHabit = new Map<string, Set<DateString>>();
  for (const r of rested) (byHabit.get(r.habitId) ?? byHabit.set(r.habitId, new Set(covered)).get(r.habitId)!).add(r.date);
  const rest = new Set(covered);
  return (id) => byHabit.get(id) ?? rest;
});
