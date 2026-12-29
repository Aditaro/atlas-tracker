import { NextResponse } from "next/server";
import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { reminders, tasks, xpEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid, newId } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";
import { nextInstanceAfterCompletion } from "@/lib/recurrence";
import { xpForAction } from "@/lib/xp";

/**
 * Tick a task off, or put it back.
 *
 * Completing a REPEATING task writes the next instance. That is the whole
 * design: the table never fills with unbounded future rows, and next week's
 * task appears exactly when this week's is done.
 *
 * The trap it has to survive is a double tap. Two "done" requests must not
 * produce two copies of next week — an outbox replaying a queued write does
 * exactly that, and you would find out a fortnight later with four of
 * everything. The guard is a check for an open task in the same series on the
 * same day, which is idempotent no matter how many times it runs.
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
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const undo = new URL(request.url).searchParams.get("undo") === "1";

  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .limit(1);

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  if (undo) {
    await db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({ status: "todo", completedAt: null, updatedAt: new Date() })
        .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)));

      // Ticking a repeating task moved its reminder on to the next one, so bring it back.
      if (task.recurrenceRule && task.scheduledFor) {
        const [next] = await tx.select({ id: tasks.id }).from(tasks)
          .where(and(eq(tasks.userId, user.id), eq(tasks.parentTaskId, task.parentTaskId ?? id), isNull(tasks.completedAt), gt(tasks.scheduledFor, task.scheduledFor)))
          .orderBy(tasks.scheduledFor).limit(1);
        if (next) await tx.update(reminders).set({ taskId: id }).where(and(eq(reminders.taskId, next.id), eq(reminders.userId, user.id)));
      }

      /*
       * The XP goes back with it. Leaving it behind means a tick-untick loop
       * mints XP forever, which is the one way a derived-from-a-ledger design
       * can still be gamed.
       */
      await tx
        .delete(xpEvents)
        .where(
          and(
            eq(xpEvents.userId, user.id),
            eq(xpEvents.sourceType, "task"),
            eq(xpEvents.sourceId, id),
          ),
        );
    });

    return NextResponse.json({ id, status: "todo" });
  }

  // Already done. Say so rather than 409 — a replayed write must not stall
  // the queue behind it, and the state it wanted is the state.
  if (task.status === "done") {
    return NextResponse.json({ id, status: "done", replayed: true });
  }

  const today = userToday(user.timezone);

  /*
   * The series root. The first task is its own root and every successor points
   * back at it, so the chain stays one level deep instead of growing a linked
   * list that gets longer every week.
   */
  const rootId = task.parentTaskId ?? task.id;

  let successorId: string | null = null;
  let successorDate: string | null = null;
  let completed = false;

  await db.transaction(async (tx) => {
    /*
     * The initial read above makes the ordinary path pleasant to reason about,
     * but it cannot protect against two requests both reading "todo" before
     * either writes. Claim the transition with the status in the WHERE clause:
     * PostgreSQL serializes competing updates to this row, and only one may
     * turn an open task into "done". That one request owns successor creation.
     */
    const transitioned = await tx
      .update(tasks)
      .set({ status: "done", completedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(tasks.id, id),
          eq(tasks.userId, user.id),
          inArray(tasks.status, ["todo", "in_progress"]),
        ),
      )
      .returning({ id: tasks.id });

    if (transitioned.length === 0) return;
    completed = true;

    if (task.recurrenceRule && task.scheduledFor) {
      const [series] = await tx
        .select({ monthDay: sql<number>`max(extract(day from ${tasks.scheduledFor}))::int` })
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), or(eq(tasks.id, rootId), eq(tasks.parentTaskId, rootId))!));
      const next = nextInstanceAfterCompletion(task.recurrenceRule, task.scheduledFor, series);
      if (next) {
        // Keep the duplicate guard on this transaction's connection. Calling
        // a query helper backed by the global client here can need a second
        // connection while this one holds the task-row lock.
        const [existingSuccessor] = await tx
          .select({ id: tasks.id })
          .from(tasks)
          .where(
            and(
              eq(tasks.userId, user.id),
              or(eq(tasks.id, rootId), eq(tasks.parentTaskId, rootId))!,
              eq(tasks.scheduledFor, next),
              inArray(tasks.status, ["todo", "in_progress"]),
              isNull(tasks.completedAt),
            ),
          )
          .limit(1);
        if (!existingSuccessor) {
          successorId = newId();
          successorDate = next;
        }
      }
    }

    const [{ nextSort }] = await tx
      .select({ nextSort: sql<number>`coalesce(max(${tasks.sort}), -1) + 1` })
      .from(tasks)
      .where(eq(tasks.userId, user.id));

    await tx
      .insert(xpEvents)
      .values({
        userId: user.id,
        sourceType: "task",
        sourceId: id,
        amount: xpForAction("task_complete"),
        reason: task.title,
      })
      .onConflictDoNothing();

    if (successorId && successorDate) {
      await tx.insert(tasks).values({
        id: successorId,
        userId: user.id,
        title: task.title,
        notes: task.notes,
        scheduledFor: successorDate,
        priority: task.priority,
        projectId: task.projectId,
        recurrenceRule: task.recurrenceRule,
        parentTaskId: rootId,
        sort: nextSort,
      });
      // The reminder is about the repeating thing, so it goes on to the next one.
      await tx.update(reminders).set({ taskId: successorId }).where(and(eq(reminders.taskId, id), eq(reminders.userId, user.id)));
    }
  });

  // Another request may have changed the task while this one was waiting on
  // the row lock. A second completion is an idempotent replay; a cancellation
  // or other state change must not be misreported as a successful completion.
  if (!completed) {
    const [current] = await db
      .select({ status: tasks.status })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);
    if (current?.status === "done") {
      return NextResponse.json({ id, status: "done", replayed: true });
    }
    return NextResponse.json(
      { error: "Task is no longer open." },
      { status: 409 },
    );
  }

  return NextResponse.json({
    id,
    status: "done",
    completedOn: today,
    next: successorDate,
  });
}
