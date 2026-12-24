import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { metricPoints, metricSeries } from "@/db/schema";
import { isUuid } from "@/lib/ids";

type SeriesSummary = {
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
