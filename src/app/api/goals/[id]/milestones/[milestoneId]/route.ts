import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goalMilestones, goals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { milestonePatchSchema } from "@/lib/goals-shared";
import { isUuid } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";

type Ctx = { params: Promise<{ id: string; milestoneId: string }> };

/** Resolve the milestone only through a goal the signed-in user owns. */
async function ownedMilestone(userId: string, goalId: string, milestoneId: string) {
  const [row] = await db.select({ id: goalMilestones.id }).from(goalMilestones)
    .innerJoin(goals, eq(goals.id, goalMilestones.goalId))
    .where(and(eq(goalMilestones.id, milestoneId), eq(goalMilestones.goalId, goalId), eq(goals.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, milestoneId } = await ctx.params;
  if (!isUuid(id) || !isUuid(milestoneId)) return NextResponse.json({ error: "Checkpoint not found" }, { status: 404 });

  const parsed = milestonePatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the checkpoint", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  if (!(await ownedMilestone(user.id, id, milestoneId))) {
    return NextResponse.json({ error: "Checkpoint not found" }, { status: 404 });
  }
  const { title, dueOn, done } = parsed.data;
  await db.update(goalMilestones).set({
    ...(title !== undefined ? { title } : {}),
    ...(dueOn !== undefined ? { dueOn } : {}),
    ...(done !== undefined ? { doneOn: done ? userToday(user.timezone) : null } : {}),
  }).where(eq(goalMilestones.id, milestoneId));
  return NextResponse.json({ id: milestoneId });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, milestoneId } = await ctx.params;
  if (!isUuid(id) || !isUuid(milestoneId)) return NextResponse.json({ error: "Checkpoint not found" }, { status: 404 });
  if (!(await ownedMilestone(user.id, id, milestoneId))) {
    return NextResponse.json({ error: "Checkpoint not found" }, { status: 404 });
  }
  await db.delete(goalMilestones).where(eq(goalMilestones.id, milestoneId));
  return NextResponse.json({ id: milestoneId });
}
