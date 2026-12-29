import "server-only";

import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { goalLinks, goals, metricPoints, metricSeries } from "@/db/schema";
import { isUuid } from "@/lib/ids";
import { chartRuns, type Reading, type Runs } from "@/lib/measure-chart";

export type SeriesSummary = {
  id: string; name: string; unit: string | null; direction: "up" | "down"; archived: boolean;
  latest: { date: string; value: number } | null;
  /** Today's reading if one is saved; the list's number box starts from it. */
  today: number | null;
};

export async function listSeries(userId: string, todayDate: string): Promise<SeriesSummary[]> {
  const series = await db.select().from(metricSeries).where(eq(metricSeries.userId, userId)).orderBy(asc(metricSeries.archived), asc(metricSeries.sort), asc(metricSeries.name));
  if (series.length === 0) return [];
  // The newest reading per series; one query each, so one chatty series can't starve the rest.
  const recent = await Promise.all(series.map((s) => db.select({ date: metricPoints.date, value: metricPoints.value }).from(metricPoints).where(eq(metricPoints.seriesId, s.id)).orderBy(desc(metricPoints.date)).limit(1)));
  // One query for every series' reading today, rather than one per row.
  const todays = await db.select({ seriesId: metricPoints.seriesId, value: metricPoints.value }).from(metricPoints)
    .innerJoin(metricSeries, eq(metricPoints.seriesId, metricSeries.id))
    .where(and(eq(metricSeries.userId, userId), eq(metricPoints.date, todayDate)));
  const todayBy = new Map(todays.map((t) => [t.seriesId, t.value]));
  return series.map((s, i) => ({
    id: s.id, name: s.name, unit: s.unit, direction: s.direction, archived: s.archived,
    latest: recent[i][0] ?? null,
    today: todayBy.get(s.id) ?? null,
  }));
}

export async function getSeries(userId: string, id: string, limit: number | null = 90) {
  if (!isUuid(id)) return null;
  const [s] = await db.select().from(metricSeries).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, userId))).limit(1);
  if (!s) return null;
  const query = db.select({ date: metricPoints.date, value: metricPoints.value, note: metricPoints.note }).from(metricPoints).where(eq(metricPoints.seriesId, id)).orderBy(desc(metricPoints.date));
  const points = limit === null ? await query : await query.limit(limit);
  return { series: s, points };
}

export type MeasureGoal = { id: string; title: string; target: number };

/** The running goal that follows each measure and has a number to reach. The one due first, if there are two. */
export async function getMeasureGoals(userId: string, ids: readonly string[]): Promise<Map<string, MeasureGoal>> {
  if (ids.length === 0) return new Map();
  const rows = await db.select({ measure: goalLinks.sourceId, id: goals.id, title: goals.title, target: goals.targetValue }).from(goalLinks).innerJoin(goals, eq(goals.id, goalLinks.goalId))
    .where(and(eq(goals.userId, userId), eq(goals.status, "active"), isNotNull(goals.targetValue), eq(goalLinks.sourceType, "metric_series"), inArray(goalLinks.sourceId, [...ids])))
    .orderBy(sql`${goals.dueOn} desc nulls first`);
  return new Map(rows.map((r) => [r.measure, { id: r.id, title: r.title, target: r.target! }]));
}

/** Each measure's readings, cut down to what its chart draws. One row a measure, however many years there are. */
export async function getMeasureRuns(userId: string, today: string): Promise<Map<string, Runs>> {
  const rows = await db.select({ id: metricPoints.seriesId, points: sql<[string, number][]>`json_agg(json_build_array(${metricPoints.date}, ${metricPoints.value}) order by ${metricPoints.date})` })
    .from(metricPoints).innerJoin(metricSeries, eq(metricSeries.id, metricPoints.seriesId)).where(eq(metricSeries.userId, userId)).groupBy(metricPoints.seriesId);
  return new Map(rows.map((r) => [r.id, chartRuns(r.points.map(([date, value]): Reading => ({ date, value })), today)]));
}
