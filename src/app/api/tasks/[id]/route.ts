import { NextResponse } from "next/server";
import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { ownsProject } from "@/lib/queries/tasks";
import { taskInputSchema } from "@/lib/tasks/shared";

/** Edit a task. */
export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const parsed = taskInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;

  if (input.projectId && !(await ownsProject(user.id, input.projectId))) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  if (input.recurrenceRule && !input.scheduledFor) {
    return NextResponse.json(
      { error: "A repeating task needs a day to start on" },
      { status: 400 },
    );
  }

  // Scoped by user id as well as row id — never trust the path alone.
  const [row] = await db
    .update(tasks)
    .set({
      title: input.title,
      notes: input.notes || null,
      scheduledFor: input.scheduledFor || null,
      priority: input.priority,
      projectId: input.projectId || null,
      recurrenceRule: input.recurrenceRule || null,
      updatedAt: new Date(),
    })
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .returning({ id: tasks.id });

  if (!row) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  return NextResponse.json({ id: row.id });
}

/**
 * Delete a task.
 *
 * A real delete: a task you decided not to do is noise, not history. Its
 * successors cascade, which is right — deleting a repeating task should end
 * the series rather than leave orphans repeating forever.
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
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const deleted = await db.transaction(async (tx) => {
    // Every repeat points at the first one and would go with it, finished ones too. The next oldest takes its place.
    const rest = and(eq(tasks.parentTaskId, id), eq(tasks.userId, user.id));
    const [heir] = await tx.select({ id: tasks.id }).from(tasks).where(rest).orderBy(asc(tasks.scheduledFor), asc(tasks.createdAt)).limit(1);
    if (heir) {
      await tx.update(tasks).set({ parentTaskId: heir.id }).where(and(rest, ne(tasks.id, heir.id)));
      await tx.update(tasks).set({ parentTaskId: null }).where(eq(tasks.id, heir.id));
    }
    return tx.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, user.id))).returning({ id: tasks.id });
  });

  // Already gone is the state the caller wanted. A replayed delete from the
  // outbox must not stall the queue behind it on a 404.
  return NextResponse.json({ id, deleted: deleted.length });
}
