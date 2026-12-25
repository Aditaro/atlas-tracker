import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projectNotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isAfter } from "@/lib/dates";
import { goalNoteSchema } from "@/lib/goals-shared";
import { isUuid } from "@/lib/ids";
import { ownsProject } from "@/lib/queries/tasks";
import { userToday } from "@/lib/queries/today";

/** Log what you did. The client's id makes a retry land on the same entry. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id: projectId } = await ctx.params;
  if (!isUuid(projectId) || !(await ownsProject(user.id, projectId))) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const parsed = goalNoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || isAfter(parsed.data.date, userToday(user.timezone))) return NextResponse.json({ error: "Write something, for today or earlier" }, { status: 400 });
  const { id } = parsed.data;
  const [row] = await db.insert(projectNotes).values({ ...parsed.data, projectId }).onConflictDoNothing().returning({ id: projectNotes.id });
  if (row) return NextResponse.json({ id }, { status: 201 });
  const [mine] = await db.select({ id: projectNotes.id }).from(projectNotes).where(and(eq(projectNotes.id, id), eq(projectNotes.projectId, projectId))).limit(1);
  return mine ? NextResponse.json({ id, replayed: true }) : NextResponse.json({ error: "Could not save that" }, { status: 409 });
}
