import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { workoutExercises, workouts, workoutSets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { upsertSetSchema } from "@/lib/fitness/shared";
import { isUuid, newId } from "@/lib/ids";
import { getWorkoutDetail } from "@/lib/queries/fitness";

/**
 * Write one set. The hot path — one request per tick.
 *
 * Idempotent by construction rather than by bookkeeping: `workout_sets` is
 * unique on (workout_exercise_id, set_index), so a re-sent set updates the row
 * it already wrote instead of stacking a second one. That is the same property
 * `habit_logs(habit_id, date)` gives the habit endpoint, and it is what lets
 * the offline outbox replay a queued tick without thinking about it.
 */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }
  const parsed = upsertSetSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;

  /*
   * Prove the entry belongs to this workout AND this workout to this user,
   * in one query. Never trust the path id alone: without the join, anyone who
   * knows a `workoutExerciseId` could write a set into someone else's session.
   */
  const [entry] = await db
    .select({ id: workoutExercises.id, endedAt: workouts.endedAt })
    .from(workoutExercises)
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(
      and(
        eq(workoutExercises.id, input.workoutExerciseId),
        eq(workoutExercises.workoutId, id),
        eq(workouts.userId, user.id),
      ),
    )
    .limit(1);

  if (!entry) {
    return NextResponse.json({ error: "Exercise not found" }, { status: 404 });
  }

  /*
   * A finished session is settled. Its personal records and its XP were
   * computed against the set list as it stood at finish, and `PATCH {finish}`
   * will not re-run because it is guarded on `ended_at` — so a late write
   * (an outbox replay, a second tab, a retried request) would silently change
   * the volume and the history behind records that are already written.
   */
  if (entry.endedAt) {
    return NextResponse.json(
      { error: "That session is already finished." },
      { status: 409 },
    );
  }

  await db
    .insert(workoutSets)
    .values({
      id: newId(),
      workoutExerciseId: input.workoutExerciseId,
      setIndex: input.setIndex,
      kind: input.kind,
      reps: input.reps ?? null,
      weightKg: input.weightKg ?? null,
      distanceM: input.distanceM ?? null,
      durationS: input.durationS ?? null,
      // The value is stored as entered; `effortScale` records which scale that
      // was, so a history mixing RIR and RPE still reads on one axis.
      rpe: input.effort ?? null,
      effortScale: input.effortScale ?? null,
      completed: input.completed,
    })
    .onConflictDoUpdate({
      target: [workoutSets.workoutExerciseId, workoutSets.setIndex],
      set: {
        kind: input.kind,
        reps: input.reps ?? null,
        weightKg: input.weightKg ?? null,
        distanceM: input.distanceM ?? null,
        durationS: input.durationS ?? null,
        rpe: input.effort ?? null,
        effortScale: input.effortScale ?? null,
        completed: input.completed,
        updatedAt: new Date(),
      },
    });

  // Return the recomputed session: the response is the truth, so the client
  // never has to guess what a write did to the totals.
  return NextResponse.json(await getWorkoutDetail(user.id, id));
}
