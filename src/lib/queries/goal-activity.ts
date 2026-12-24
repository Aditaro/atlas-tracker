import "server-only";

import { and, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { habitLogs, habits, hobbySessions, tasks, users, workouts } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import type { SourcePoint } from "@/lib/goals";

type ActivityLink = { sourceType: string; sourceId: string };

/**
 * Dated activity behind habit, task and workout goal links, keyed "type:sourceId".
 * The one loader for the goals page and the monthly look-back, so they cannot disagree.
 *
 * A task link points at a project and a workout link at a routine; either may instead
 * hold the user's own id, meaning "all of them".
 */
export async function getActivityPoints(userId: string, links: ActivityLink[], range?: { from: DateString; to: DateString }): Promise<Map<string, SourcePoint[]>> {
  const idsOf = (type: string) => [...new Set(links.filter((l) => l.sourceType === type).map((l) => l.sourceId))];
  const [habitIds, projectIds, routineIds, hobbyIds] = [idsOf("habit"), idsOf("task"), idsOf("workout"), idsOf("hobby")];
  // Tasks store an instant; the day it counts for is the user's own.
  const doneOn = sql<DateString>`(${tasks.completedAt} at time zone ${users.timezone})::date::text`;

  const [habitRows, taskRows, workoutRows, hobbyRows] = await Promise.all([
    habitIds.length
      ? db.select({ id: habitLogs.habitId, date: habitLogs.date, value: habitLogs.value, target: habits.targetValue }).from(habitLogs)
          .innerJoin(habits, eq(habits.id, habitLogs.habitId))
          .where(and(inArray(habitLogs.habitId, habitIds), range && gte(habitLogs.date, range.from), range && lte(habitLogs.date, range.to)))
      : [],
    projectIds.length
      ? db.select({ id: tasks.projectId, date: doneOn }).from(tasks).innerJoin(users, eq(users.id, tasks.userId))
          .where(and(
            eq(tasks.userId, userId), eq(tasks.status, "done"), isNotNull(tasks.completedAt),
            projectIds.includes(userId) ? undefined : inArray(tasks.projectId, projectIds),
            range && sql`${doneOn} between ${range.from} and ${range.to}`,
          ))
      : [],
    routineIds.length
      ? db.select({ id: workouts.routineId, date: workouts.date }).from(workouts)
          .where(and(
            eq(workouts.userId, userId), isNotNull(workouts.endedAt),
            routineIds.includes(userId) ? undefined : inArray(workouts.routineId, routineIds),
            range && gte(workouts.date, range.from), range && lte(workouts.date, range.to),
          ))
      : [],
    hobbyIds.length
      ? db.select({ id: hobbySessions.hobbyId, date: hobbySessions.date, minutes: hobbySessions.minutes }).from(hobbySessions)
          .where(and(inArray(hobbySessions.hobbyId, hobbyIds), range && gte(hobbySessions.date, range.from), range && lte(hobbySessions.date, range.to)))
      : [],
  ]);

  const points = new Map<string, SourcePoint[]>();
  const add = (key: string, point: SourcePoint) => {
    const list = points.get(key);
    if (list) list.push(point); else points.set(key, [point]);
  };
  for (const r of habitRows) add(`habit:${r.id}`, { date: r.date, value: r.value ?? 1, done: r.value >= (r.target ?? 1) });
  for (const r of hobbyRows) add(`hobby:${r.id}`, { date: r.date, value: (r.minutes ?? 0) / 60 });
  for (const [type, rows] of [["task", taskRows], ["workout", workoutRows]] as const) {
    for (const r of rows) {
      add(`${type}:${userId}`, { date: r.date, value: 1 });
      if (r.id) add(`${type}:${r.id}`, { date: r.date, value: 1 });
    }
  }
  return points;
}
