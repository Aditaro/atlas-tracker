import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { metricPoints, metricSeries } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { isUuid } from "@/lib/ids";
import { pointsInputSchema } from "@/lib/metrics-shared";

async function ownedSeries(userId: string, id: string) {
  if (!isUuid(id)) return false;
  const [s] = await db.select({ id: metricSeries.id }).from(metricSeries).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, userId))).limit(1);
  return Boolean(s);
}

/** Add or correct readings. One value per day: writing a date again replaces it, so re-importing is safe. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!(await ownedSeries(user.id, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = pointsInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the readings", detail: parsed.error.flatten().fieldErrors }, { status: 400 });

  // A repeated date inside one request would make ON CONFLICT hit one row twice; keep the last.
  const byDate = new Map(parsed.data.points.map((p) => [p.date, p]));
  const rows = [...byDate.values()].map((p) => ({ seriesId: id, date: p.date, value: p.value, note: p.note ?? null }));
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += 500) {
      await tx.insert(metricPoints).values(rows.slice(i, i + 500)).onConflictDoUpdate({
        target: [metricPoints.seriesId, metricPoints.date],
        set: { value: sql`excluded.value`, note: sql`coalesce(excluded.note, ${metricPoints.note})`, updatedAt: sql`now()` },
      });
    }
  });
  return NextResponse.json({ saved: rows.length });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!(await ownedSeries(user.id, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = z.object({ date: z.string().refine(isValidDateString) }).safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Check the date" }, { status: 400 });
  const gone = await db.delete(metricPoints).where(and(eq(metricPoints.seriesId, id), eq(metricPoints.date, body.data.date))).returning({ id: metricPoints.id });
  if (gone.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
