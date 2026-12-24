import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { accounts, habits, metricSeries, notes, tasks, workouts } from "@/db/schema";
import type { DecisionLinkSourceType } from "@/lib/decisions-shared";

/**
 * A decision link is polymorphic, so a database FK cannot prove that it is
 * both a real row and this user's row. Keep that check in one server-only
 * function instead of accepting an opaque UUID from the browser.
 */
export async function decisionLinkSourceExists(userId: string, type: DecisionLinkSourceType, id: string) {
  switch (type) {
    case "habit": {
      const [row] = await db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, id), eq(habits.userId, userId))).limit(1);
      return Boolean(row);
    }
    case "metric_series": {
      const [row] = await db.select({ id: metricSeries.id }).from(metricSeries).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, userId))).limit(1);
      return Boolean(row);
    }
    case "account": {
      const [row] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).limit(1);
      return Boolean(row);
    }
    case "task": {
      const [row] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).limit(1);
      return Boolean(row);
    }
    case "note": {
      const [row] = await db.select({ id: notes.id }).from(notes).where(and(eq(notes.id, id), eq(notes.userId, userId))).limit(1);
      return Boolean(row);
    }
    case "workout": {
      const [row] = await db.select({ id: workouts.id }).from(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, userId))).limit(1);
      return Boolean(row);
    }
  }
}
