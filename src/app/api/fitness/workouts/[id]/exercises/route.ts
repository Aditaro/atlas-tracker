import { NextResponse } from "next/server";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { exercises, workoutExercises, workouts, workoutSets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { modeForKind } from "@/lib/fitness/sets";
import { addEntrySchema } from "@/lib/fitness/shared";
import { isUuid } from "@/lib/ids";
import { getWorkoutDetail } from "@/lib/queries/fitness";
import { prepareEntries } from "@/lib/queries/fitness-session";

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/**
 * Add an exercise mid-session — one you decided to do, or the first one in a
 * freestyle session that started empty.
 *
 * It arrives prefilled from ITS OWN last session: same sets, same reps and
 * weight by position, with progression's opinion applied. An unplanned
 * exercise shouldn't start by asking you to retype last week either.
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
  const parsed = addEntrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;

  const [workout] = await db
    .select({ id: workouts.id, endedAt: workouts.endedAt })
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, user.id)))
    .limit(1);

  if (!workout) {
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }
  if (workout.endedAt) {
    return NextResponse.json(
      { error: "That session is already finished." },
      { status: 409 },
    );
  }

  // Built-ins and this user's own exercises, never anyone else's.
  const [exercise] = await db
    .select()
    .from(exercises)
    .where(
      and(
        eq(exercises.id, input.exerciseId),
        or(isNull(exercises.userId), eq(exercises.userId, user.id))!,
      ),
    )
    .limit(1);

  if (!exercise) {
    return NextResponse.json({ error: "Exercise not found" }, { status: 404 });
  }

  // Already in this session — adding it twice would give one exercise two
  // independent set lists, which is not what "add" meant.
  const [duplicate] = await db
    .select({ id: workoutExercises.id })
    .from(workoutExercises)
    .where(
      and(
        eq(workoutExercises.workoutId, id),
        eq(workoutExercises.exerciseId, input.exerciseId),
      ),
    )
    .limit(1);

  /*
   * Already there. A replay from the offline outbox reads a 409 as a permanent
   * failure and stops the queue behind it, so the honest answer is the state
   * it wanted, plus a note that nothing new happened.
   */
  if (duplicate) {
    return NextResponse.json({
      ...(await getWorkoutDetail(user.id, id)),
      replayed: true,
    });
  }

  const [{ nextSort }] = await db
    .select({ nextSort: sql<number>`coalesce(max(${workoutExercises.sort}), -1) + 1` })
    .from(workoutExercises)
    .where(eq(workoutExercises.workoutId, id));

  const [prepared] = await prepareEntries(user.id, id, [
    {
      exerciseId: exercise.id,
      exerciseKind: exercise.kind,
      bodyPart: exercise.bodyPart,
      targetMuscle: exercise.targetMuscle,
      secondaryMuscles: asStringArray(exercise.secondaryMuscles),
      sort: nextSort,
      target: {
        mode: input.mode ?? modeForKind(exercise.kind),
        sets: input.sets,
      },
    },
  ]);

  await db.transaction(async (tx) => {
    await tx.insert(workoutExercises).values(prepared.entry);
    if (prepared.sets.length > 0) {
      await tx.insert(workoutSets).values(prepared.sets);
    }
  });

  return NextResponse.json(await getWorkoutDetail(user.id, id), { status: 201 });
}
