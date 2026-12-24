import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { planOverrides, routines, routineSchedule } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { patchRoutineSchema } from "@/lib/fitness/shared";
import { isUuid } from "@/lib/ids";
import { textReplacesRows } from "@/lib/queries/workout-notes";

/** Change a routine's name or its text. Workouts already logged keep what they recorded. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  const parsed = patchRoutineSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten() }, { status: 400 });

  const { name, notes, progressionPolicy } = parsed.data;
  const row = await db.transaction(async (tx) => {
    const [saved] = await tx
      .update(routines)
      .set({ name, notes: notes === undefined ? undefined : notes || null, progressionPolicy, updatedAt: new Date() })
      .where(and(eq(routines.id, id), eq(routines.userId, user.id)))
      .returning({ id: routines.id });
    if (saved && notes !== undefined) await textReplacesRows(tx, id);
    return saved;
  });
  return row ? NextResponse.json(row) : NextResponse.json({ error: "Routine not found" }, { status: 404 });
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

  const row = await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(routines)
      .set({ archived: !restore, updatedAt: new Date() })
      .where(and(eq(routines.id, id), eq(routines.userId, user.id)))
      .returning({ id: routines.id, archived: routines.archived });
    // Gone from the list means gone from the week, or the plan keeps asking for it.
    if (changed && !restore) {
      await tx.delete(routineSchedule).where(eq(routineSchedule.routineId, id));
      await tx.delete(planOverrides).where(eq(planOverrides.routineId, id));
    }
    return changed;
  });

  if (!row) {
    return NextResponse.json({ error: "Routine not found" }, { status: 404 });
  }
  return NextResponse.json(row);
}
