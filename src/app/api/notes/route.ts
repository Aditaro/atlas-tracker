import { NextResponse } from "next/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { noteLinks, notes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid, newId } from "@/lib/ids";
import { replaceLinks } from "@/lib/note-links-server";
import { noteInputSchema } from "@/lib/notes";

/** Create a note and materialise its outgoing wikilinks. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = noteInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const id = isUuid(body?.id) ? body.id : newId();
  const input = parsed.data;
  const result = await db.transaction(async (tx) => {
    const [row] = await tx.insert(notes).values({ id, userId: user.id, ...input, date: input.date || null }).onConflictDoNothing().returning({ id: notes.id });
    if (!row) return null;
    await replaceLinks(tx, user.id, id, input.bodyMd);
    const sourceRows = await tx.select({ id: notes.id }).from(notes).where(eq(notes.userId, user.id));
    if (sourceRows.length > 0) await tx.update(noteLinks).set({ targetNoteId: id, updatedAt: new Date() }).where(and(eq(noteLinks.targetTitleRaw, input.title), isNull(noteLinks.targetNoteId), inArray(noteLinks.sourceNoteId, sourceRows.map((source) => source.id))));
    return row;
  });
  if (!result) {
    const [existing] = await db.select({ id: notes.id }).from(notes).where(and(eq(notes.id, id), eq(notes.userId, user.id))).limit(1);
    if (existing) return NextResponse.json({ id, replayed: true });
    return NextResponse.json({ error: input.kind === "journal" ? "A journal entry already exists for that day." : "Could not create" }, { status: 409 });
  }
  return NextResponse.json({ id }, { status: 201 });
}
