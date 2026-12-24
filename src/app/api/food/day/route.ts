import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { macroDays } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isAfter, isValidDateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { macroDayDeleteSchema, macroDaySchema } from "@/lib/macro-days";
import { getFoodDay } from "@/lib/queries/nutrition";
import { userToday } from "@/lib/queries/today";

/** One day, recomputed. What the day view refetches against. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const requested = new URL(request.url).searchParams.get("date");
  const date =
    requested && isValidDateString(requested)
      ? requested
      : userToday(user.timezone);

  return NextResponse.json(await getFoodDay(user.id, date));
}

/**
 * Type in a day's totals from another app. Replaces the figures for that date
 * (one row per user and date), and the day view then counts these instead of
 * the foods logged for it.
 */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = macroDaySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || isAfter(parsed.data.date, userToday(user.timezone))) {
    return NextResponse.json(
      { error: "Check the numbers and the date" },
      { status: 400 },
    );
  }

  const { date, ...figures } = parsed.data;
  await db
    .insert(macroDays)
    .values({ id: newId(), userId: user.id, date, ...figures })
    .onConflictDoUpdate({
      target: [macroDays.userId, macroDays.date],
      set: { ...figures, updatedAt: new Date() },
    });

  return NextResponse.json(await getFoodDay(user.id, date));
}

/** Clear a typed day. The day goes back to counting the foods logged for it. */
export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = macroDayDeleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || isAfter(parsed.data.date, userToday(user.timezone))) {
    return NextResponse.json({ error: "Check the date" }, { status: 400 });
  }

  const { date } = parsed.data;
  await db
    .delete(macroDays)
    .where(and(eq(macroDays.userId, user.id), eq(macroDays.date, date)));

  return NextResponse.json(await getFoodDay(user.id, date));
}
