import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { personalRecords, workouts, xpEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordsFor } from "@/lib/fitness/records";
import { completedWorkSets } from "@/lib/fitness/sets";
import { patchWorkoutSchema } from "@/lib/fitness/shared";
import { isUuid, newId } from "@/lib/ids";
import {
  getExerciseHistories,
  getWorkoutDetail,
} from "@/lib/queries/fitness";
import { xpForAction } from "@/lib/xp";

/** The session as the logger reads it. */
export async function GET(
  _request: Request,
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
  const detail = await getWorkoutDetail(user.id, id);
  if (!detail) {
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }

  return NextResponse.json(detail);
}

/**
 * Rename, annotate, or finish.
 *
 * Finishing stamps `ended_at`, writes any personal records, and awards XP.
 *
 * It is a ONE-TIME TRANSITION, guarded on `ended_at` already being null. The
 * XP row is idempotent on its own — (source_type, source_id, reason) is unique
 * — but personal records are not: records are detected against a history that
 * EXCLUDES this session, so a second finish sees exactly what the first saw
 * and would write the same records again. Guarding the transition is what
 * makes a replayed finish a no-op rather than a duplicate.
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
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }
  const parsed = patchWorkoutSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", detail: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;

  const detail = await getWorkoutDetail(user.id, id);
  if (!detail) {
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }

  const performed = detail.entries.reduce(
    (total, entry) => total + completedWorkSets(entry.sets),
    0,
  );

  /*
   * Finishing is the one-time part. The other fields are not.
   *
   * `PATCH { finish: true, notes: "felt heavy" }` against a session that has
   * already ended still has a note to save — bailing early on the replay
   * would drop it and report success. So the guard covers the finish WORK,
   * not the whole request.
   */
  const alreadyEnded = detail.workout.endedAt !== null;
  const finishing = Boolean(input.finish) && !alreadyEnded;

  // Only a session that has never ended can be refused for being empty. One
  // that ended is being edited, not finished, and its notes are welcome.
  if (input.finish && !alreadyEnded && performed === 0) {
    return NextResponse.json(
      { error: "Nothing logged yet — tick a set first, or discard the session." },
      { status: 400 },
    );
  }

  // History for the records comparison, with THIS session excluded so it is
  // never judged against itself.
  const histories = finishing
    ? await getExerciseHistories(
        user.id,
        detail.entries.map((entry) => entry.exerciseId),
        { excludeWorkoutId: id },
      )
    : new Map();

  /*
   * One record per (exercise, kind), keeping the best.
   *
   * A routine may legitimately list the same exercise twice, which becomes two
   * `workout_exercises` rows. Each is judged against a history that excludes
   * this whole workout, so both see the same prior best and both claim the
   * record — and `personal_records` has no unique constraint to stop them.
   */
  const hits = finishing
    ? [
        ...detail.entries
          .flatMap((entry) =>
            recordsFor(histories.get(entry.exerciseId) ?? [], entry.sets).map(
              (hit) => ({ ...hit, entry }),
            ),
          )
          .reduce((best, hit) => {
            const key = `${hit.entry.exerciseId}|${hit.kind}`;
            const held = best.get(key);
            const better =
              !held ||
              (hit.kind === "best_pace"
                ? hit.value < held.value
                : hit.value > held.value);
            if (better) best.set(key, hit);
            return best;
          }, new Map<string, ReturnType<typeof recordsFor>[number] & { entry: (typeof detail.entries)[number] }>())
          .values(),
      ]
    : [];

  let ended = false;

  await db.transaction(async (tx) => {
    /*
     * The `ended_at IS NULL` predicate is what makes finishing atomic.
     *
     * `alreadyEnded` was read outside this transaction, so two concurrent
     * finishes — a double tap, a retry racing the live one, an outbox replay —
     * both see null and both proceed. `xp_events` survives that on its unique
     * triple, but `personal_records` has NO unique constraint, so both would
     * insert the same records. Letting the database decide which one wins is
     * the only version of this guard that actually holds.
     */
    const rows = await tx
      .update(workouts)
      .set({
        ...(input.name !== undefined ? { name: input.name || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        ...(input.perceivedEffort !== undefined
          ? { perceivedEffort: input.perceivedEffort ?? null }
          : {}),
        ...(finishing ? { endedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workouts.id, id),
          eq(workouts.userId, user.id),
          ...(finishing ? [isNull(workouts.endedAt)] : []),
        ),
      )
      .returning({ id: workouts.id });

    // Nothing came back: someone else finished it between our read and now.
    ended = rows.length > 0;
    if (!finishing || !ended) return;

    if (hits.length > 0) {
      await tx.insert(personalRecords).values(
        hits.map((hit) => ({
          id: newId(),
          userId: user.id,
          exerciseId: hit.entry.exerciseId,
          kind: hit.kind,
          value: hit.value,
          achievedAt: new Date(),
          // The set responsible, where one is. `1rm` and `max_volume` are
          // properties of the session rather than of a single row.
          workoutSetId: null,
        })),
      );
    }

    await tx
      .insert(xpEvents)
      .values({
        id: newId(),
        userId: user.id,
        sourceType: "workout",
        sourceId: id,
        amount: xpForAction("workout_logged"),
        reason: "workout_logged",
      })
      .onConflictDoNothing();
  });

  const after = await getWorkoutDetail(user.id, id);
  return NextResponse.json({
    workout: after,
    records: (ended ? hits : []).map(({ entry, ...hit }) => ({
      ...hit,
      exerciseId: entry.exerciseId,
      exerciseName: entry.exerciseName,
    })),
    // Says the finish was a no-op, while whatever else came with it landed.
    ...(input.finish && (!finishing || !ended) ? { replayed: true } : {}),
  });
}

/**
 * Discard a session.
 *
 * A real delete, unlike a habit — but only while nothing has been logged. Once
 * a set is ticked the session is history, and history is kept: the XP, the
 * records and the calendar row all hang off it.
 */
export async function DELETE(
  _request: Request,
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
  const detail = await getWorkoutDetail(user.id, id);
  if (!detail) {
    // Already gone. A replayed discard has got what it wanted.
    return NextResponse.json({ id, replayed: true });
  }

  const performed = detail.entries.reduce(
    (total, entry) => total + completedWorkSets(entry.sets),
    0,
  );

  if (performed > 0) {
    return NextResponse.json(
      { error: "This session has sets logged against it — it can't be discarded." },
      { status: 409 },
    );
  }

  // workout_exercises and workout_sets cascade.
  await db
    .delete(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, user.id)));

  return NextResponse.json({ id });
}
