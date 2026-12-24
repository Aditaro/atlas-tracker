import "server-only";

import { and, asc, desc, eq, gte, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { projects, tasks } from "@/db/schema";
import { addDays, type DateString } from "@/lib/dates";
import { describeRule } from "@/lib/recurrence";
import type { Priority } from "@/lib/tasks/grouping";

/** Everything the task screens read. One batched query per screen, never N. */

export type TaskRow = {
  id: string;
  title: string;
  notes: string | null;
  status: "todo" | "in_progress" | "done" | "cancelled";
  priority: Priority;
  scheduledFor: DateString | null;
  completedAt: Date | null;
  projectId: string | null;
  projectName: string | null;
  projectColor: string | null;
  recurrenceRule: string | null;
  /** "every week on Monday", or null when it does not repeat. */
  repeatLabel: string | null;
  sort: number;
};

export type ProjectRow = {
  id: string;
  name: string;
  color: string | null;
  archived: boolean;
};

const selection = {
  id: tasks.id,
  title: tasks.title,
  notes: tasks.notes,
  status: tasks.status,
  priority: tasks.priority,
  scheduledFor: tasks.scheduledFor,
  completedAt: tasks.completedAt,
  projectId: tasks.projectId,
  projectName: projects.name,
  projectColor: projects.color,
  recurrenceRule: tasks.recurrenceRule,
  sort: tasks.sort,
};

const withRepeat = (row: Omit<TaskRow, "repeatLabel">): TaskRow => ({
  ...row,
  repeatLabel: row.recurrenceRule ? describeRule(row.recurrenceRule) : null,
});

/** Everything still to do — no date filter, because "someday" is a bucket. */
export async function getOpenTasks(userId: string): Promise<TaskRow[]> {
  const rows = await db
    .select(selection)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(tasks.userId, userId),
        or(eq(tasks.status, "todo"), eq(tasks.status, "in_progress"))!,
      ),
    )
    .orderBy(asc(tasks.scheduledFor), asc(tasks.sort), asc(tasks.createdAt));
  return rows.map(withRepeat);
}

/**
 * Recently finished, newest first.
 *
 * Bounded to a fortnight rather than "all of them": the value of seeing done
 * work is the sense that the week went somewhere, and a list of everything you
 * have ever finished does not deliver that.
 */
export async function getRecentlyDone(
  userId: string,
  today: DateString,
  { days = 14, limit = 30 } = {},
): Promise<TaskRow[]> {
  const since = new Date(`${addDays(today, -days)}T00:00:00Z`);
  const rows = await db
    .select(selection)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(
      and(
        eq(tasks.userId, userId),
        eq(tasks.status, "done"),
        isNotNull(tasks.completedAt),
        gte(tasks.completedAt, since),
      ),
    )
    .orderBy(desc(tasks.completedAt))
    .limit(limit);
  return rows.map(withRepeat);
}

export async function getTask(
  userId: string,
  id: string,
): Promise<TaskRow | null> {
  const [row] = await db
    .select(selection)
    .from(tasks)
    .leftJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .limit(1);
  return row ? withRepeat(row) : null;
}

export async function getProjects(
  userId: string,
  { includeArchived = false } = {},
): Promise<ProjectRow[]> {
  return db
    .select({
      id: projects.id,
      name: projects.name,
      color: projects.color,
      archived: projects.archived,
    })
    .from(projects)
    .where(
      includeArchived
        ? eq(projects.userId, userId)
        : and(eq(projects.userId, userId), eq(projects.archived, false)),
    )
    .orderBy(asc(projects.sort), asc(projects.name));
}

/** True when this project exists and belongs to the user. */
export async function ownsProject(
  userId: string,
  projectId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1);
  return Boolean(row);
}

/**
 * Is there already an open task in this series on this day?
 *
 * This is what stops a double-tapped "done" writing two of next week's task.
 * The series is identified by the root's id: the first task is its own root,
 * and every successor carries `parent_task_id` pointing at it.
 */
export async function seriesHasOpenTaskOn(
  userId: string,
  rootId: string,
  date: DateString,
): Promise<boolean> {
  const [row] = await db
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        or(eq(tasks.id, rootId), eq(tasks.parentTaskId, rootId))!,
        eq(tasks.scheduledFor, date),
        or(eq(tasks.status, "todo"), eq(tasks.status, "in_progress"))!,
        isNull(tasks.completedAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}
