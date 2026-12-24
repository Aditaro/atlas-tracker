import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goalMilestones, goals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { milestoneInputSchema } from "@/lib/goals-shared";
import { isUuid, newId } from "@/lib/ids";

/** Add a dated checkpoint. A client-supplied id makes a retry land on the same row. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

  const parsed = milestoneInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the checkpoint", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;

  const [goal] = await db.select({ id: goals.id }).from(goals)
    .where(and(eq(goals.id, id), eq(goals.userId, user.id))).limit(1);
  if (!goal) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

  const milestoneId = input.id ?? newId();
  const [row] = await db.insert(goalMilestones)
    .values({ id: milestoneId, goalId: id, title: input.title, dueOn: input.dueOn })
    .onConflictDoNothing().returning({ id: goalMilestones.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });

  // Same id again: fine if it is this goal's own row, a conflict otherwise.
  const [existing] = await db.select({ id: goalMilestones.id }).from(goalMilestones)
    .where(and(eq(goalMilestones.id, milestoneId), eq(goalMilestones.goalId, id))).limit(1);
  if (existing) return NextResponse.json({ id: existing.id, replayed: true });
  return NextResponse.json({ error: "Could not save checkpoint" }, { status: 409 });
}
