import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { metricSeries } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { isUuid } from "@/lib/ids";
import { forgetSource } from "@/lib/queries/forget-source";
import { seriesKey, seriesPatchSchema } from "@/lib/metrics-shared";

/** Rename, change unit or direction, or archive and restore a series. Its readings are kept. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = seriesPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const { name, unit, direction, archived } = parsed.data;
  if (name !== undefined) {
    const [duplicate] = await db.select({ id: metricSeries.id }).from(metricSeries)
      .where(and(eq(metricSeries.userId, user.id), eq(metricSeries.key, seriesKey(name)), ne(metricSeries.id, id))).limit(1);
    if (duplicate) return NextResponse.json({ error: "You already track something with that name" }, { status: 409 });
  }
  try {
    const rows = await db.update(metricSeries).set({
      ...(name !== undefined && { name }),
      ...(unit !== undefined && { unit: unit || null }),
      ...(direction !== undefined && { direction }),
      ...(archived !== undefined && { archived }),
    }).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, user.id))).returning({ id: metricSeries.id });
    if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "You already track something with that name" }, { status: 409 });
    throw error;
  }
  return NextResponse.json({ ok: true });
}

/** Permanently delete a series. Its readings cascade; goals that followed it lose the link too. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const deleted = await db.transaction(async (tx) => {
    const rows = await tx.delete(metricSeries).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, user.id))).returning({ id: metricSeries.id });
    if (rows.length === 0) return false;
    await forgetSource(tx, "metric_series", id);
    return true;
  });
  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
