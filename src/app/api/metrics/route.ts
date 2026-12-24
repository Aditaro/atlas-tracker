import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { metricSeries } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { seriesInputSchema, seriesKey } from "@/lib/metrics-shared";

/** Start tracking a number (weight, steps, problems solved…). Same name twice is a 409, same id twice is a replay. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = seriesInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { name, unit, direction } = parsed.data;
  const id = parsed.data.id ?? newId();
  const [row] = await db.insert(metricSeries)
    .values({ id, userId: user.id, key: seriesKey(name), name, unit: unit || null, direction })
    .onConflictDoNothing().returning({ id: metricSeries.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: metricSeries.id }).from(metricSeries).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, user.id))).limit(1);
  if (mine) return NextResponse.json({ id: mine.id, replayed: true });
  return NextResponse.json({ error: "You already track something with that name" }, { status: 409 });
}
