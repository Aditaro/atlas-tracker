import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { projectPatchSchema } from "@/lib/projects";
import { forgetSource } from "@/lib/queries/forget-source";
import { userToday } from "@/lib/queries/today";

/** Change what it says, finish it, or open it again. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const parsed = projectPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the project" }, { status: 400 });
  const { finished, name, description, dueOn } = parsed.data;
  const rows = await db.update(projects).set({
    name,
    description: description === undefined ? undefined : description || null,
    dueOn,
    finishedOn: finished === undefined ? undefined : finished ? userToday(user.timezone) : null,
    updatedAt: new Date(),
  }).where(and(eq(projects.id, id), eq(projects.userId, user.id))).returning({ id: projects.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Project not found" }, { status: 404 });
}

/** Delete a project and its log. Its tasks and goals stay, on their own. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const gone = await db.transaction(async (tx) => {
    const rows = await tx.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, user.id))).returning({ id: projects.id });
    if (rows.length) await forgetSource(tx, "task", id); // a goal can count a project's finished tasks
    return rows.length > 0;
  });
  return gone ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Project not found" }, { status: 404 });
}
