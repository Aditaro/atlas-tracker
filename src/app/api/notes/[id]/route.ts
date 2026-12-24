import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { decisionLinks, decisions, notes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { isUuid } from "@/lib/ids";
import { noteInputSchema } from "@/lib/notes";
import { replaceLinks } from "@/lib/note-links-server";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Note not found" }, { status: 404 });
  const parsed = noteInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });

  const input = parsed.data;
  let row: { id: string } | null;
  try {
    row = await db.transaction(async (tx) => {
      const [updated] = await tx.update(notes).set({ ...input, date: input.date || null, updatedAt: new Date() })
        .where(and(eq(notes.id, id), eq(notes.userId, user.id))).returning({ id: notes.id });
      if (!updated) return null;
      await replaceLinks(tx, user.id, id, input.bodyMd);
      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: "A journal entry already exists for that day." }, { status: 409 });
    }
    throw error;
  }
  if (!row) return NextResponse.json({ error: "Note not found" }, { status: 404 });
  return NextResponse.json({ id });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Note not found" }, { status: 404 });
  // Someone's own words: deleting them means they are gone, along with the old decision a note may have come from.
  await db.transaction(async (tx) => {
    const [gone] = await tx.delete(notes).where(and(eq(notes.id, id), eq(notes.userId, user.id))).returning({ id: notes.id });
    if (!gone) return;
    await tx.delete(decisions).where(and(eq(decisions.id, id), eq(decisions.userId, user.id)));
    await tx.delete(decisionLinks).where(and(eq(decisionLinks.sourceType, "note"), eq(decisionLinks.sourceId, id)));
  });
  return NextResponse.json({ id });
}
