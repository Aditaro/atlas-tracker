import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { goalStatusSchema } from "@/lib/goals-shared";
import { isUuid } from "@/lib/ids";

/** Pause, resume, mark achieved, or abandon a goal. Its progress stays derived; only the lifecycle is stored. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  const parsed = goalStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the status" }, { status: 400 });
  const rows = await db.update(goals).set({ status: parsed.data.status, updatedAt: new Date() }).where(and(eq(goals.id, id), eq(goals.userId, user.id))).returning({ id: goals.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Goal not found" }, { status: 404 });
}

/** Delete a goal with its links, check-ins and milestones. The records it measured are untouched. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Goal not found" }, { status: 404 });
  const rows = await db.delete(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id))).returning({ id: goals.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Goal not found" }, { status: 404 });
}
