import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { workoutExercises, workouts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { completedWorkSets } from "@/lib/fitness/sets";
import { isUuid } from "@/lib/ids";
import { getWorkoutDetail } from "@/lib/queries/fitness";

/**
 * Remove an exercise from a session you decided not to do.
 *
 * Its sets cascade. That is the right behaviour here and the wrong one for a
 * habit: unticked draft rows are a plan, not a record, so there is nothing to
 * preserve. A finished session is a different matter — see the guard below.
 */
export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string; entryId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id, entryId } = await ctx.params;
  if (!isUuid(id) || !isUuid(entryId)) {
    return NextResponse.json({ error: "Exercise not found" }, { status: 404 });
  }

  // One query proves the entry is in this workout and the workout is this
  // user's — the same join the set endpoint uses, for the same reason.
  const [entry] = await db
    .select({ id: workoutExercises.id, endedAt: workouts.endedAt })
    .from(workoutExercises)
    .innerJoin(workouts, eq(workouts.id, workoutExercises.workoutId))
    .where(
      and(
        eq(workoutExercises.id, entryId),
        eq(workoutExercises.workoutId, id),
        eq(workouts.userId, user.id),
      ),
    )
    .limit(1);

  if (!entry) {
    // Already gone — a replayed delete has got what it wanted.
    const detail = await getWorkoutDetail(user.id, id);
    if (!detail) {
      return NextResponse.json({ error: "Workout not found" }, { status: 404 });
    }
    return NextResponse.json(detail);
  }

  if (entry.endedAt) {
    return NextResponse.json(
      { error: "That session is already finished." },
      { status: 409 },
    );
  }

  /*
   * The cascade is right for DRAFT rows and wrong for logged ones.
   *
   * "Unticked rows are a plan, not a record" holds until you have ticked some,
   * and then one mis-tap on a trash icon takes real work with it and there is
   * no undo. Untick the sets first if you really mean to remove it.
   */
  const detail = await getWorkoutDetail(user.id, id);
  const logged = detail?.entries.find((e) => e.id === entryId);
  const performed = logged ? completedWorkSets(logged.sets) : 0;
  if (performed > 0) {
    return NextResponse.json(
      {
        error: `That exercise has ${performed} set${performed === 1 ? "" : "s"} logged against it. Untick them first if you want it gone.`,
      },
      { status: 409 },
    );
  }

  await db.delete(workoutExercises).where(eq(workoutExercises.id, entryId));

  return NextResponse.json(await getWorkoutDetail(user.id, id));
}
