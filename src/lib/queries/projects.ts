import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { projectNotes, projects } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import { projectProgress } from "@/lib/projects";
import type { GoalSummary } from "@/lib/queries/goals";
import { getProjectTasks, type TaskRow } from "@/lib/queries/tasks";

export type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  dueOn: DateString | null;
  finishedOn: DateString | null;
  progress: ReturnType<typeof projectProgress>;
  /** Soonest first; tasks with no day come last. */
  open: TaskRow[];
  /** Newest first. */
  done: TaskRow[];
  goals: GoalSummary[];
  lastNote: { date: DateString; body: string } | null;
};

/**
 * Projects with everything in them, unfinished and soonest first. Goals are handed in because
 * working them out is the slow part, and Home has already started on it.
 */
export async function getProjectSummaries(userId: string, goals: Promise<GoalSummary[]>, only?: string): Promise<ProjectSummary[]> {
  const mine = and(eq(projects.userId, userId), eq(projects.archived, false), only ? eq(projects.id, only) : undefined);
  const [rows, tasks, latest, allGoals] = await Promise.all([
    db.select().from(projects).where(mine).orderBy(asc(projects.dueOn), desc(projects.createdAt)),
    getProjectTasks(userId, only),
    db.selectDistinctOn([projectNotes.projectId]).from(projectNotes)
      .where(inArray(projectNotes.projectId, db.select({ id: projects.id }).from(projects).where(mine)))
      .orderBy(projectNotes.projectId, desc(projectNotes.date), desc(projectNotes.createdAt)),
    goals,
  ]);
  return rows.map((p) => {
    const inIt = tasks.filter((t) => t.projectId === p.id), itsGoals = allGoals.filter((g) => g.projectId === p.id);
    const note = latest.find((n) => n.projectId === p.id);
    return {
      id: p.id, name: p.name, description: p.description, dueOn: p.dueOn, finishedOn: p.finishedOn,
      progress: projectProgress(inIt, itsGoals),
      open: inIt.filter((t) => t.status !== "done"),
      done: inIt.filter((t) => t.status === "done").sort((a, b) => Number(b.completedAt) - Number(a.completedAt)),
      goals: itsGoals,
      lastNote: note ? { date: note.date, body: note.body } : null,
    };
  }).sort((a, b) => Number(Boolean(a.finishedOn)) - Number(Boolean(b.finishedOn)));
}

/** Newest first. Only call it for a project you have already loaded as its owner. */
export const getProjectNotes = (projectId: string) =>
  db.select({ id: projectNotes.id, date: projectNotes.date, body: projectNotes.body }).from(projectNotes)
    .where(eq(projectNotes.projectId, projectId)).orderBy(desc(projectNotes.date), desc(projectNotes.createdAt));
