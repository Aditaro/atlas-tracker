import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { studyPresets } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { studyPresetInputSchema } from "@/lib/study-shared";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Timer preset not found" }, { status: 404 });
  const parsed = studyPresetInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the timer settings", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const [row] = await db.update(studyPresets).set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(studyPresets.id, id), eq(studyPresets.userId, user.id))).returning({ id: studyPresets.id });
  return row ? NextResponse.json({ id: row.id }) : NextResponse.json({ error: "Timer preset not found" }, { status: 404 });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Timer preset not found" }, { status: 404 });
  const [row] = await db.update(studyPresets).set({ archived: true, updatedAt: new Date() })
    .where(and(eq(studyPresets.id, id), eq(studyPresets.userId, user.id))).returning({ id: studyPresets.id });
  return row ? NextResponse.json({ id: row.id }) : NextResponse.json({ error: "Timer preset not found" }, { status: 404 });
}
