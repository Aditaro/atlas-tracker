import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { noteLinks, notes } from "@/db/schema";
import { newId } from "@/lib/ids";
import { wikilinkTargets } from "@/lib/notes";

type LinkExecutor = Pick<typeof db, "delete" | "select" | "insert">;

/** Rebuild a note's outgoing wikilinks. Lives outside the route file: routes may only export HTTP handlers. */
export async function replaceLinks(executor: LinkExecutor, userId: string, sourceNoteId: string, bodyMd: string) {
  await executor.delete(noteLinks).where(eq(noteLinks.sourceNoteId, sourceNoteId));
  const targets = wikilinkTargets(bodyMd);
  if (!targets.length) return;

  const candidates = await executor.select({ id: notes.id, title: notes.title }).from(notes)
    .where(and(eq(notes.userId, userId), eq(notes.archived, false), inArray(notes.title, targets)));
  const idByTitle = new Map(candidates.map((note) => [note.title, note.id]));
  await executor.insert(noteLinks).values(targets.map((title) => ({
    id: newId(), sourceNoteId, targetTitleRaw: title,
    targetNoteId: idByTitle.get(title) === sourceNoteId ? null : (idByTitle.get(title) ?? null),
  }))).onConflictDoNothing();
}
