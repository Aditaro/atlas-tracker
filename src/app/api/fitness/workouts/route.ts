import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { workoutExercises, workouts, workoutSets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { createWorkoutSchema } from "@/lib/fitness/shared";
import { newId } from "@/lib/ids";
import { getRoutinePlan } from "@/lib/queries/fitness";
import { prepareEntries } from "@/lib/queries/fitness-session";
import { userToday } from "@/lib/queries/today";

/**
 * Start a session.
 *
 * The client supplies the id, so a retried or replayed request lands on the
 * same workout instead of starting a second one — the same contract as
 * src/app/api/habits/route.ts, and what makes the offline outbox safe.
 *
 * From a routine, the session is built complete: entries in order, sets
 * prefilled from last time, and each entry's `target_json` recording what was
 * prescribed. Freestyle creates an empty session you fill as you go.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = createWorkoutSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = input.id ?? newId();
  const today = userToday(user.timezone);
  const date = input.date ?? today;

  if (date > today) {
    return NextResponse.json(
      { error: "That day hasn't happened yet." },
      { status: 400 },
    );
  }

  // A replay of a create we already handled. Report success — the intended
  // state is the state — rather than building a second copy of the session.
  const [existing] = await db
    .select({ id: workouts.id })
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, user.id)))
    .limit(1);

  if (existing) {
    return NextResponse.json({ id: existing.id, replayed: true });
  }

  const routine = input.routineId
    ? await getRoutinePlan(user.id, input.routineId)
    : null;

  if (input.routineId && !routine) {
    return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  }

  // Prefill reads history, so it happens before the transaction opens rather
  // than holding one open across every exercise's lookup.
  const prepared = routine
    ? await prepareEntries(
        user.id,
        id,
        routine.entries.map((entry) => ({
          exerciseId: entry.exerciseId,
          exerciseKind: entry.exerciseKind,
          bodyPart: entry.bodyPart,
          targetMuscle: entry.targetMuscle,
          secondaryMuscles: entry.secondaryMuscles,
          sort: entry.sort,
          supersetGroup: entry.supersetGroup,
          notes: entry.notes,
          target: entry.target,
          policy: entry.policy,
          routinePolicy: routine.progressionPolicy,
        })),
      )
    : [];

  const created = await db.transaction(async (tx) => {
    /*
     * The entry inserts hang off THIS insert's result, not off the lookup
     * above. Two concurrent creates carrying the same client id both pass
     * that lookup; the second `onConflictDoNothing` is a no-op, but an
     * unconditional entry insert would then give the session every exercise
     * and every prefilled set twice. Returning nothing means someone else got
     * there first, and there is nothing left to do.
     */
    const [row] = await tx
      .insert(workouts)
      .values({
        id,
        userId: user.id,
        routineId: routine?.id ?? null,
        date,
        startedAt: new Date(),
        name: input.name ?? routine?.name ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: workouts.id });

    if (!row) return false;

    if (prepared.length > 0) {
      await tx.insert(workoutExercises).values(prepared.map((p) => p.entry));
      const sets = prepared.flatMap((p) => p.sets);
      if (sets.length > 0) await tx.insert(workoutSets).values(sets);
    }
    return true;
  });

  if (!created) return NextResponse.json({ id, replayed: true });
  return NextResponse.json({ id }, { status: 201 });
}
