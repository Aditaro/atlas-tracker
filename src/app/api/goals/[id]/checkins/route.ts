import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goalCheckins, goals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidCheckinWeek } from "@/lib/goal-cadence";
import { checkinInputSchema } from "@/lib/goals-shared";
import { isUuid } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";

/**
 * Save this goal's check-in for one week. There is one per goal per week, so
 * saving again edits it: a retry or a second edit can never create a duplicate.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

  const parsed = checkinInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the check-in", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const input = parsed.data;
  if (!isValidCheckinWeek(input.weekStart, userToday(user.timezone))) {
    return NextResponse.json({ error: "A check-in covers a week that has started, beginning on its Monday." }, { status: 400 });
  }

  const [goal] = await db.select({ id: goals.id }).from(goals)
    .where(and(eq(goals.id, id), eq(goals.userId, user.id))).limit(1);
  if (!goal) return NextResponse.json({ error: "Goal not found" }, { status: 404 });

  const values = {
    confidence: input.confidence,
    feeling: input.feeling || null,
    blockers: input.blockers || null,
    note: input.note || null,
  };
  const [row] = await db.insert(goalCheckins)
    .values({ goalId: id, weekStart: input.weekStart, ...values })
    .onConflictDoUpdate({ target: [goalCheckins.goalId, goalCheckins.weekStart], set: { ...values, updatedAt: new Date() } })
    .returning({ id: goalCheckins.id });
  return NextResponse.json({ id: row.id }, { status: 200 });
}
