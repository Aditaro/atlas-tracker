import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { routines, workouts, xpEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { workoutNoteSchema } from "@/lib/fitness/shared";
import { newId } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";
import { xpForAction } from "@/lib/xp";
import { textReplacesRows } from "@/lib/queries/workout-notes";

/**
 * Log a finished workout as text, or change one already logged. The client names it, so sending
 * the same one again updates it instead of adding a second. Optionally keeps the text as a routine.
 */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = workoutNoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the form" }, { status: 400 });
  const { id, saveRoutine, ...input } = parsed.data;
  if (input.date > userToday(user.timezone)) return NextResponse.json({ error: "That day hasn't happened yet" }, { status: 400 });

  const result = await db.transaction(async (tx) => {
    let routineId = input.routineId ?? null;
    if (routineId) {
      const [mine] = await tx.select({ id: routines.id }).from(routines).where(and(eq(routines.id, routineId), eq(routines.userId, user.id)));
      if (!mine) return { error: "Routine not found", status: 404 };
    }
    if (saveRoutine) {
      const [same] = await tx.select({ id: routines.id }).from(routines)
        .where(and(eq(routines.userId, user.id), eq(routines.archived, false), sql`lower(${routines.name}) = lower(${input.name})`)).limit(1);
      if (same) {
        await tx.update(routines).set({ notes: input.notes, updatedAt: new Date() }).where(eq(routines.id, same.id));
        await textReplacesRows(tx, same.id);
        routineId = same.id;
      } else {
        const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(${routines.sort}), -1)::int + 1` }).from(routines).where(eq(routines.userId, user.id));
        routineId = newId();
        await tx.insert(routines).values({ id: routineId, userId: user.id, name: input.name!, notes: input.notes, sort: next });
      }
    }
    const values = { routineId, date: input.date, name: input.name || null, notes: input.notes, perceivedEffort: input.effort ?? null, tags: input.tags };
    const [created] = await tx.insert(workouts).values({ id, userId: user.id, endedAt: new Date(), ...values }).onConflictDoNothing().returning({ id: workouts.id });
    if (!created) {
      const [updated] = await tx.update(workouts).set({ ...values, updatedAt: new Date() })
        .where(and(eq(workouts.id, id), eq(workouts.userId, user.id))).returning({ id: workouts.id });
      if (!updated) return { error: "Could not save", status: 409 };
    }
    // Unique per workout, so editing never awards it twice.
    await tx.insert(xpEvents).values({ id: newId(), userId: user.id, sourceType: "workout", sourceId: id, amount: xpForAction("workout_logged"), reason: "workout_logged" }).onConflictDoNothing();
    return { created: Boolean(created) };
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ id }, { status: result.created ? 201 : 200 });
}
