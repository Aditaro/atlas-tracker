import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { ownsProject } from "@/lib/queries/tasks";
import { taskInputSchema } from "@/lib/tasks/shared";

/**
 * Add a task.
 *
 * The client supplies the id, so a retried or replayed request lands on the
 * same row instead of adding the same thing twice — the contract every other
 * write in Atlas uses, and what makes the offline outbox safe.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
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

  /*
   * A repeat needs a date to repeat FROM. "Every week" with no day attached
   * has no next instance to compute, so the task would complete once and the
   * series would silently end.
   */
  if (input.recurrenceRule && !input.scheduledFor) {
    return NextResponse.json(
      { error: "A repeating task needs a day to start on" },
      { status: 400 },
    );
  }

  const id = input.id ?? newId();

  const [{ nextSort }] = await db
    .select({ nextSort: sql<number>`coalesce(max(${tasks.sort}), -1) + 1` })
    .from(tasks)
    .where(eq(tasks.userId, user.id));

  const [row] = await db
    .insert(tasks)
    .values({
      id,
      userId: user.id,
      title: input.title,
      notes: input.notes || null,
      scheduledFor: input.scheduledFor || null,
      priority: input.priority,
      projectId: input.projectId || null,
      recurrenceRule: input.recurrenceRule || null,
      sort: nextSort,
    })
    .onConflictDoNothing()
    .returning({ id: tasks.id });

  if (!row) {
    const [existing] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json({ error: "Could not create" }, { status: 409 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}
