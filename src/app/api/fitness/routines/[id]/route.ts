import { NextResponse } from "next/server";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { exercises, routineExercises, routines } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { patchRoutineSchema } from "@/lib/fitness/shared";
import { isUuid, newId } from "@/lib/ids";
import { getRoutinePlan } from "@/lib/queries/fitness";

/**
 * Edit a routine.
 *
 * `entries` REPLACES the exercise list rather than patching it row by row.
 * Editing a routine is a rare, deliberate act on a short list, and the whole
 * list is what the editor holds — so sending it whole keeps ordering, superset
 * grouping and removal consistent in one write instead of three endpoints that
 * can interleave badly.
 *
 * Replacing is still idempotent: sending the same list twice leaves the same
 * rows. Note this does NOT touch history — `workout_exercises.target_json`
 * recorded what each past session was actually prescribed, which is exactly
 * why editing a routine cannot rewrite the verdict on sessions already logged.
 */
export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  }
  const parsed = patchRoutineSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;

  const [routine] = await db
    .select({ id: routines.id })
    .from(routines)
    .where(and(eq(routines.id, id), eq(routines.userId, user.id)))
    .limit(1);

  if (!routine) {
    return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  }

  /*
   * Every exercise must be one this user can see: a built-in, or their own.
   *
   * Without this, a routine can be pointed at ANY uuid — including someone
   * else's private custom exercise — and `getRoutinePlan` joins `exercises`
   * unscoped, so its name and muscles come straight back out. Starting a
   * session from that routine copies it into `workout_exercises` too. The
   * mid-session add endpoint already scopes this; so must this one.
   */
  if (input.entries && input.entries.length > 0) {
    const wanted = [...new Set(input.entries.map((entry) => entry.exerciseId))];
    const visible = await db
      .select({ id: exercises.id })
      .from(exercises)
      .where(
        and(
          inArray(exercises.id, wanted),
          or(isNull(exercises.userId), eq(exercises.userId, user.id))!,
        ),
      );

    if (visible.length !== wanted.length) {
      return NextResponse.json(
        { error: "That routine refers to an exercise that doesn't exist." },
        { status: 400 },
      );
    }
  }

  await db.transaction(async (tx) => {
    if (input.name !== undefined || input.notes !== undefined || input.progressionPolicy) {
      await tx
        .update(routines)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
          ...(input.progressionPolicy
            ? { progressionPolicy: input.progressionPolicy }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(routines.id, id));
    }

    if (!input.entries) return;

    await tx.delete(routineExercises).where(eq(routineExercises.routineId, id));

    if (input.entries.length > 0) {
      await tx.insert(routineExercises).values(
        input.entries.map((entry, index) => ({
          id: newId(),
          routineId: id,
          exerciseId: entry.exerciseId,
          sort: index,
          mode: entry.mode ?? null,
          targetSets: entry.targetSets ?? null,
          targetReps: entry.targetReps ?? null,
          targetWeightKg: entry.targetWeightKg ?? null,
          targetDurationS: entry.targetDurationS ?? null,
          targetDistanceM: entry.targetDistanceM ?? null,
          perSide: entry.perSide ?? false,
          supersetGroup: entry.supersetGroup ?? null,
          progressionPolicy: entry.progressionPolicy ?? null,
          incrementKg: entry.incrementKg ?? null,
          repsMin: entry.repsMin ?? null,
          repsMax: entry.repsMax ?? null,
          restSeconds: entry.restSeconds ?? null,
          notes: entry.notes ?? null,
        })),
      );
    }
  });

  return NextResponse.json(await getRoutinePlan(user.id, id));
}

/**
 * Archive or restore. Never a hard delete: workouts reference the routine, and
 * `routines.id` is what `workouts.routine_id` points at.
 */
export async function DELETE(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  }
  const restore = new URL(request.url).searchParams.get("restore") === "1";

  const [row] = await db
    .update(routines)
    .set({ archived: !restore, updatedAt: new Date() })
    .where(and(eq(routines.id, id), eq(routines.userId, user.id)))
    .returning({ id: routines.id, archived: routines.archived });

  if (!row) {
    return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  }
  return NextResponse.json(row);
}
