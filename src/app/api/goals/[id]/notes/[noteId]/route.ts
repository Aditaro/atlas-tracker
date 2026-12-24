import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { goalNotes, goals } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string; noteId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, noteId } = await ctx.params;
  if (!isUuid(id) || !isUuid(noteId)) return NextResponse.json({ error: "Note not found" }, { status: 404 });
  const mine = db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
  const rows = await db.delete(goalNotes).where(and(eq(goalNotes.id, noteId), inArray(goalNotes.goalId, mine))).returning({ id: goalNotes.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Note not found" }, { status: 404 });
}
