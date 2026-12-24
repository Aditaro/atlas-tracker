import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goalNotes, goals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isAfter } from "@/lib/dates";
import { goalNoteSchema } from "@/lib/goals-shared";
import { isUuid } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";

/** Write down how it went. The client's id makes a retry land on the same note. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id: goalId } = await ctx.params;
  if (!isUuid(goalId)) return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  const parsed = goalNoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || isAfter(parsed.data.date, userToday(user.timezone))) return NextResponse.json({ error: "Write something, for today or earlier" }, { status: 400 });
  const [goal] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, goalId), eq(goals.userId, user.id))).limit(1);
  if (!goal) return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  const { id } = parsed.data;
  const [row] = await db.insert(goalNotes).values({ ...parsed.data, goalId }).onConflictDoNothing().returning({ id: goalNotes.id });
  if (row) return NextResponse.json({ id }, { status: 201 });
  const [mine] = await db.select({ id: goalNotes.id }).from(goalNotes).where(and(eq(goalNotes.id, id), eq(goalNotes.goalId, goalId))).limit(1);
  return mine ? NextResponse.json({ id, replayed: true }) : NextResponse.json({ error: "Could not save that" }, { status: 409 });
}
