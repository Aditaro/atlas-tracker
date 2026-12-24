import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { files, voiceNotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { voicePatchSchema } from "@/lib/voice-shared";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = voicePatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form" }, { status: 400 });
  const rows = await db.update(voiceNotes).set(parsed.data).where(and(eq(voiceNotes.id, id), eq(voiceNotes.userId, user.id))).returning({ id: voiceNotes.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [note] = await db.select({ fileId: voiceNotes.fileId }).from(voiceNotes).where(and(eq(voiceNotes.id, id), eq(voiceNotes.userId, user.id)));
  if (!note) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await db.delete(files).where(and(eq(files.id, note.fileId), eq(files.userId, user.id))); // cascades note + blob
  return NextResponse.json({ ok: true });
}
