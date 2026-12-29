import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { challenges, goals, habits, hobbies, metricSeries, reminders, tasks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { AUTOMATIC, REMINDER_TARGETS } from "@/lib/reminders";
import { reminderInputSchema } from "@/lib/reminder-schemas";

const OWNED = { task: tasks, goal: goals, challenge: challenges, hobby: hobbies, measure: metricSeries };

/** Create a reminder. The target must belong to this user; a retry with the same id is a no-op. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = reminderInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the reminder", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;

  if (input.kind === "habit") {
    const [h] = await db.select({ id: habits.id }).from(habits)
      .where(and(eq(habits.id, input.habitId!), eq(habits.userId, user.id), eq(habits.kind, "build"))).limit(1);
    if (!h) return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }
  if (input.kind in OWNED) {
    const kind = input.kind as keyof typeof OWNED, table = OWNED[kind] as typeof tasks; // all have an id and a userId
    const [mine] = await db.select({ id: table.id }).from(table).where(and(eq(table.id, input[REMINDER_TARGETS[kind]]!), eq(table.userId, user.id))).limit(1);
    if (!mine) return NextResponse.json({ error: `That ${kind} is gone` }, { status: 404 });
  }

  if (input.kind in AUTOMATIC) {
    const [have] = await db.select({ id: reminders.id }).from(reminders).where(and(eq(reminders.userId, user.id), eq(reminders.kind, input.kind))).limit(1);
    if (have && have.id !== input.id) return NextResponse.json({ error: "That one is already on" }, { status: 409 });
  }

  const id = input.id ?? newId();
  const [row] = await db.insert(reminders)
    .values({ ...input, id, userId: user.id })
    .onConflictDoNothing().returning({ id: reminders.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [existing] = await db.select({ id: reminders.id }).from(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, user.id))).limit(1);
  if (existing) return NextResponse.json({ id: existing.id, replayed: true });
  return NextResponse.json({ error: "Could not save reminder" }, { status: 409 });
}
