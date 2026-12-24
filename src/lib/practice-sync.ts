import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { metricPoints, metricSeries, practiceProblems } from "@/db/schema";
import { SOLVED_SERIES } from "@/lib/practice";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Make the "Problems solved" measure match the problem log for one day: the
 * point equals that day's count, and disappears at zero. Call inside the same
 * transaction as the insert/delete so the two can never disagree.
 */
export async function syncSolvedPoint(tx: Tx, userId: string, date: string) {
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(practiceProblems).where(and(eq(practiceProblems.userId, userId), eq(practiceProblems.date, date)));
  const [series] = await tx.insert(metricSeries).values({ userId, ...SOLVED_SERIES, direction: "up" })
    .onConflictDoUpdate({ target: [metricSeries.userId, metricSeries.key], set: { archived: false } }).returning({ id: metricSeries.id });
  if (n === 0) await tx.delete(metricPoints).where(and(eq(metricPoints.seriesId, series.id), eq(metricPoints.date, date)));
  else await tx.insert(metricPoints).values({ seriesId: series.id, date, value: n }).onConflictDoUpdate({ target: [metricPoints.seriesId, metricPoints.date], set: { value: n, updatedAt: new Date() } });
}
