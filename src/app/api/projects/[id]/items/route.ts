import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals, tasks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { projectItemSchema } from "@/lib/projects";
import { ownsProject } from "@/lib/queries/tasks";

/** Put a task or goal in this project, or take it out. Either way, doing it twice changes nothing more. */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id: projectId } = await ctx.params;
  if (!isUuid(projectId) || !(await ownsProject(user.id, projectId))) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const parsed = projectItemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a task or a goal" }, { status: 400 });
  const { kind, id, on } = parsed.data, table = kind === "task" ? tasks : goals;
  const its = and(eq(table.id, id), eq(table.userId, user.id));
  const [item] = await db.select({ projectId: table.projectId }).from(table).where(its).limit(1);
  if (!item) return NextResponse.json({ error: `That ${kind} isn't there any more` }, { status: 404 });
  // Taking it out only applies while it is still in this one. A goal's updated_at is the day it was reached, so it stays.
  if (on) await db.update(table).set({ projectId }).where(its);
  else await db.update(table).set({ projectId: null }).where(and(its, eq(table.projectId, projectId)));
  return NextResponse.json({ ok: true });
}
