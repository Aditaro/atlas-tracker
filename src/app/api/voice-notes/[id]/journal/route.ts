import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { notes, voiceNotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { replaceLinks } from "@/lib/note-links-server";
import { NOTE_BODY_MAX } from "@/lib/notes";

/**
 * By hand only: add a voice note's title and typed text to that day's journal.
 * There is one entry per day, so an existing one is appended to, never replaced. Once; a second call is a 409.
 */
export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const result = await db.transaction(async (tx) => {
    const [voice] = await tx.select().from(voiceNotes).where(and(eq(voiceNotes.id, id), eq(voiceNotes.userId, user.id))).for("update");
    if (!voice) return { status: 404 as const, error: "Not found" };
    if (!voice.title && !voice.note) return { status: 400 as const, error: "Add a title or some text first" };
    if (voice.promotedNoteId) {
      // Deleting an entry only archives it, so a link to a deleted one doesn't count.
      const [live] = await tx.select({ id: notes.id }).from(notes).where(and(eq(notes.id, voice.promotedNoteId), eq(notes.archived, false)));
      if (live) return { status: 409 as const, error: "Already in your journal" };
    }
    const text = [voice.title && `**${voice.title}**`, voice.note].filter(Boolean).join("\n\n");

    // Create the day's entry if there is none, then lock whichever row is there.
    await tx.insert(notes).values({ userId: user.id, kind: "journal", title: `Journal, ${voice.date}`, date: voice.date }).onConflictDoNothing();
    const [entry] = await tx.select({ id: notes.id, bodyMd: notes.bodyMd }).from(notes)
      .where(and(eq(notes.userId, user.id), eq(notes.kind, "journal"), eq(notes.date, voice.date), eq(notes.archived, false))).for("update");
    const bodyMd = entry.bodyMd ? `${entry.bodyMd}\n\n${text}` : text;
    if (bodyMd.length > NOTE_BODY_MAX) return { status: 409 as const, error: "That day's journal entry is full" };
    await tx.update(notes).set({ bodyMd, updatedAt: new Date() }).where(eq(notes.id, entry.id));
    await replaceLinks(tx, user.id, entry.id, bodyMd);
    await tx.update(voiceNotes).set({ promotedNoteId: entry.id }).where(eq(voiceNotes.id, id));
    return { status: 201 as const, noteId: entry.id };
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ noteId: result.noteId }, { status: 201 });
}
