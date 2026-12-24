import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { practiceProblems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { problemPatchSchema } from "@/lib/practice";
import { syncSolvedPoint } from "@/lib/practice-sync";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = problemPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form" }, { status: 400 });
  const rows = await db.update(practiceProblems).set(parsed.data).where(and(eq(practiceProblems.id, id), eq(practiceProblems.userId, user.id))).returning({ id: practiceProblems.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const gone = await db.transaction(async (tx) => {
    const [row] = await tx.delete(practiceProblems).where(and(eq(practiceProblems.id, id), eq(practiceProblems.userId, user.id))).returning({ date: practiceProblems.date });
    if (row) await syncSolvedPoint(tx, user.id, row.date);
    return row;
  });
  return gone ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
