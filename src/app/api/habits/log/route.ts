import { NextResponse } from "next/server";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { habitLogs, habits, xpEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { addDays, isValidDateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { habitStartDate } from "@/lib/queries/habits";
import { getProgress, settlePerfectDay } from "@/lib/queries/progress";
import { getDaysOff } from "@/lib/queries/rest";
import { getTodayHabits, userToday } from "@/lib/queries/today";
import { computeStreaks, type HabitSchedule } from "@/lib/streaks";
import { habitXp } from "@/lib/xp";

const schema = z.object({
  habitId: z.string().uuid(),
  date: z.string().refine(isValidDateString, "Expected YYYY-MM-DD"),
  /** 0 clears the log for that day; anything higher records it. */
  value: z.number().min(0).max(100_000),
  /** Client-generated so a replayed write reuses the same row. */
  logId: z.string().uuid().optional(),
});

/**
 * Record or clear one day of a habit.
 *
 * Idempotent by construction rather than by bookkeeping: habit_logs is unique
 * on (habit_id, date) and xp_events is unique on (source_type, source_id,
 * reason), so replaying this — which the offline outbox will do — converges on
 * the same state instead of stacking duplicates.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { habitId, date, value, logId } = parsed.data;

  // Scope the habit to this user before touching anything it owns.
  const [habit] = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, user.id)))
    .limit(1);

  if (!habit) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }
  if (habit.kind !== "build") {
    return NextResponse.json(
      { error: "Use the slip form for a break habit" },
      { status: 400 },
    );
  }

  const today = userToday(user.timezone);
  if (date > today) {
    return NextResponse.json(
      { error: "That day hasn't happened yet." },
      { status: 400 },
    );
  }

  const target = habit.targetValue ?? 1;

  // Slipping means under half of what was due in the two weeks before. Fewer than five due days is too few to say.
  const from = addDays(date, -14), before = addDays(date, -1);
  const [recent, off] = await Promise.all([
    db.select({ date: habitLogs.date, value: habitLogs.value }).from(habitLogs).where(and(eq(habitLogs.habitId, habitId), gte(habitLogs.date, from), lt(habitLogs.date, date))),
    getDaysOff(user.id),
  ]);
  const lately = computeStreaks((habit.scheduleJson ?? { kind: "daily" }) as HabitSchedule, recent, { today: before, from, to: before, targetValue: target, startDate: habitStartDate(habit.createdAt, recent), skips: off(habitId) });
  const comeback = lately.scheduledCount >= 5 && lately.completionRate < 0.5;

  await db.transaction(async (tx) => {
    if (value <= 0) {
      const removed = await tx
        .delete(habitLogs)
        .where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.date, date)))
        .returning({ id: habitLogs.id });

      // Un-checking is undoing a misclick, not rewriting history, so the XP
      // for that specific log goes with it.
      if (removed.length > 0) {
        await tx.delete(xpEvents).where(
          and(
            eq(xpEvents.sourceType, "habit_log"),
            inArray(
              xpEvents.sourceId,
              removed.map((r) => r.id),
            ),
          ),
        );
      }
      await settlePerfectDay(tx, user.id, date);
      return;
    }

    const [log] = await tx
      .insert(habitLogs)
      .values({ id: logId ?? newId(), habitId, date, value })
      .onConflictDoUpdate({
        target: [habitLogs.habitId, habitLogs.date],
        set: { value, updatedAt: new Date() },
      })
      .returning({ id: habitLogs.id });

    // Worked out again from the amount each time, so correcting it corrects the XP and a replay changes nothing.
    await tx.delete(xpEvents).where(and(eq(xpEvents.sourceType, "habit_log"), eq(xpEvents.sourceId, log.id)));
    const amount = habitXp(habit.difficulty, value, target, comeback);
    if (amount > 0) {
      await tx.insert(xpEvents).values({ id: newId(), userId: user.id, sourceType: "habit_log", sourceId: log.id, amount, area: habit.area, reason: "habit_completed" }).onConflictDoNothing();
    }
    await settlePerfectDay(tx, user.id, date);
  });

  const [habitsNow, progression] = await Promise.all([
    getTodayHabits(user.id, today),
    getProgress(user.id),
  ]);

  return NextResponse.json({ habits: habitsNow, progression });
}
