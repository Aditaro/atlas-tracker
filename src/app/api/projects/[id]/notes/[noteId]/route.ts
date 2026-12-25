import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projectNotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { ownsProject } from "@/lib/queries/tasks";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string; noteId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, noteId } = await ctx.params;
  if (!isUuid(id) || !isUuid(noteId) || !(await ownsProject(user.id, id))) return NextResponse.json({ error: "Note not found" }, { status: 404 });
  const rows = await db.delete(projectNotes).where(and(eq(projectNotes.id, noteId), eq(projectNotes.projectId, id))).returning({ id: projectNotes.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Note not found" }, { status: 404 });
}
