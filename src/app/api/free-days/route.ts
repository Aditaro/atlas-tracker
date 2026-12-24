import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { freeDays } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { getMissedDays, getProgress, lockBalance, settlePerfectDay } from "@/lib/queries/progress";
import { userToday } from "@/lib/queries/today";

const schema = z.object({ date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD") });

/** Spend a free day on one you missed. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the date" }, { status: 400 });
  const { date } = parsed.data, today = userToday(user.timezone);
  const missed = (await getMissedDays(user.id, today)).some((d) => d.date === date);
  const result = await db.transaction(async (tx) => {
    await lockBalance(tx, user.id);
    const [already] = await tx.select({ id: freeDays.id }).from(freeDays).where(and(eq(freeDays.userId, user.id), eq(freeDays.date, date))).limit(1);
    if (already) return "done";
    if (!missed) return "nothing";
    if ((await getProgress(user.id, tx)).freeDays < 1) return "none";
    await tx.insert(freeDays).values({ id: newId(), userId: user.id, date });
    await settlePerfectDay(tx, user.id, date);
    return "done";
  });
  if (result === "nothing") return NextResponse.json({ error: "Nothing was missed that day, or it is too long ago." }, { status: 400 });
  if (result === "none") return NextResponse.json({ error: "You have no free days left." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

/** Take it back. */
export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the date" }, { status: 400 });
  const removed = await db.transaction(async (tx) => {
    const rows = await tx.delete(freeDays).where(and(eq(freeDays.userId, user.id), eq(freeDays.date, parsed.data.date))).returning({ id: freeDays.id });
    await settlePerfectDay(tx, user.id, parsed.data.date);
    return rows.length;
  });
  return removed ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
