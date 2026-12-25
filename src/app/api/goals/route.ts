import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, goalLinks, goals, habits, hobbies, metricSeries, projects, routines } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { goalInputSchema, noteGoalInputSchema, type GoalSourceType } from "@/lib/goals-shared";
import { newId } from "@/lib/ids";
import { ownsProject } from "@/lib/queries/tasks";

async function sourceExists(userId: string, type: GoalSourceType, id: string) {
  switch (type) {
    case "habit": {
      const [row] = await db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, id), eq(habits.userId, userId), eq(habits.archived, false), eq(habits.kind, "build"))).limit(1);
      return Boolean(row);
    }
    case "metric_series": {
      const [row] = await db.select({ id: metricSeries.id }).from(metricSeries).where(and(eq(metricSeries.id, id), eq(metricSeries.userId, userId), eq(metricSeries.archived, false))).limit(1);
      return Boolean(row);
    }
    case "account": {
      const [row] = await db.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId), eq(accounts.archived, false))).limit(1);
      return Boolean(row);
    }
    case "task": {
      if (id === userId) return true; // all tasks
      const [row] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId), eq(projects.archived, false))).limit(1);
      return Boolean(row);
    }
    case "hobby": {
      const [row] = await db.select({ id: hobbies.id }).from(hobbies).where(and(eq(hobbies.id, id), eq(hobbies.userId, userId), eq(hobbies.archived, false))).limit(1);
      return Boolean(row);
    }
    case "workout": {
      if (id === userId) return true; // all workouts
      const [row] = await db.select({ id: routines.id }).from(routines).where(and(eq(routines.id, id), eq(routines.userId, userId), eq(routines.archived, false))).limit(1);
      return Boolean(row);
    }
  }
}

/** That id is taken: fine if this is the same request again, not if it is anyone else's goal. */
async function replay(userId: string, id: string) {
  const [mine] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, id), eq(goals.userId, userId))).limit(1);
  return mine ? NextResponse.json({ id, replayed: true }) : NextResponse.json({ error: "Could not create goal" }, { status: 409 });
}

const noProject = () => NextResponse.json({ error: "Project not found" }, { status: 404 });

/** Create a derived goal from one source, or several counted/summed habits. Progress itself is never written here. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (body?.track === "notes") {
    const goal = noteGoalInputSchema.safeParse(body);
    if (!goal.success) return NextResponse.json({ error: "Check the goal", detail: goal.error.flatten().fieldErrors }, { status: 400 });
    const id = goal.data.id ?? newId(), { title, description, startsOn, dueOn, projectId } = goal.data;
    if (projectId && !(await ownsProject(user.id, projectId))) return noProject();
    const [row] = await db.insert(goals).values({ id, userId: user.id, title, description: description || null, startsOn, dueOn: dueOn || null, projectId: projectId || null }).onConflictDoNothing().returning({ id: goals.id });
    return row ? NextResponse.json({ id }, { status: 201 }) : replay(user.id, id);
  }
  const parsed = goalInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the goal", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;
  if (input.projectId && !(await ownsProject(user.id, input.projectId))) return noProject();
  if (!(await sourceExists(user.id, input.sourceType, input.sourceId))) {
    // `sourceId` is polymorphic, so foreign keys cannot enforce this. Scope it
    // here rather than letting another person's id become goal context.
    return NextResponse.json({ error: "That source is unavailable." }, { status: 404 });
  }
  for (const extra of input.extraSourceIds) {
    if (!(await sourceExists(user.id, "habit", extra))) return NextResponse.json({ error: "That source is unavailable." }, { status: 404 });
  }
  const id = input.id ?? newId();
  const created = await db.transaction(async (tx) => {
    const [goal] = await tx.insert(goals).values({
      id, userId: user.id, title: input.title, description: input.description || null,
      targetValue: input.targetValue, unit: input.unit || null, direction: input.direction,
      startsOn: input.startsOn, dueOn: input.dueOn || null, projectId: input.projectId || null,
      cadence: input.cadence ?? null, cadenceTarget: input.cadence ? input.cadenceTarget : null,
    }).onConflictDoNothing().returning({ id: goals.id });
    if (!goal) return false;
    await tx.insert(goalLinks).values({
      id: newId(), goalId: id, sourceType: input.sourceType, sourceId: input.sourceId,
      aggregation: input.aggregation,
    });
    for (const extra of input.extraSourceIds) {
      await tx.insert(goalLinks).values({ id: newId(), goalId: id, sourceType: "habit", sourceId: extra, aggregation: input.aggregation });
    }
    return true;
  });
  return created ? NextResponse.json({ id }, { status: 201 }) : replay(user.id, id);
}
