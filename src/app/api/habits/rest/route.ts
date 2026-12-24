import { NextResponse } from "next/server";
import { and, between, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { habits, habitSkips } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { addDays, eachDay, isValidDateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { getProgress, settlePerfectDay } from "@/lib/queries/progress";
import { getTodayHabits, userToday } from "@/lib/queries/today";

const day = z.string().refine(isValidDateString, "Expected YYYY-MM-DD");
const schema = z.object({
  /** One habit, or every habit when left out. */
  habitId: z.string().uuid().optional(),
  from: day,
  to: day,
  /** False takes the rest back. */
  rest: z.boolean(),
});
const LONGEST = 60;

/** Rest from today on: ill, travelling, or just a day off. It is free, because you said so beforehand; a day already missed needs a free day. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the dates" }, { status: 400 });
  const { habitId, from, to, rest } = parsed.data, today = userToday(user.timezone);
  if (from < today) return NextResponse.json({ error: "That day has gone. A free day can cover it." }, { status: 400 });
  if (to < from || to > addDays(today, LONGEST)) return NextResponse.json({ error: `Choose a day within the next ${LONGEST} days.` }, { status: 400 });

  const mine = await db.select({ id: habits.id }).from(habits)
    .where(and(eq(habits.userId, user.id), eq(habits.kind, "build"), habitId ? eq(habits.id, habitId) : eq(habits.archived, false)));
  if (habitId && !mine.length) return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  const ids = mine.map((h) => h.id);

  if (ids.length) await db.transaction(async (tx) => {
    if (rest) await tx.insert(habitSkips).values(ids.flatMap((id) => eachDay(from, to).map((date) => ({ id: newId(), habitId: id, date })))).onConflictDoNothing();
    else await tx.delete(habitSkips).where(and(inArray(habitSkips.habitId, ids), between(habitSkips.date, from, to)));
    if (from === today) await settlePerfectDay(tx, user.id, today);
  });
  const [habitsNow, progression] = await Promise.all([getTodayHabits(user.id, today), getProgress(user.id)]);
  return NextResponse.json({ habits: habitsNow, progression });
}
