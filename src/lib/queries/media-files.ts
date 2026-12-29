import "server-only";

import { and, desc, eq, getTableColumns } from "drizzle-orm";
import { db } from "@/db";
import { dailyPhotos, notes, voiceNotes } from "@/db/schema";

/** Every daily photo, of every set and candid, newest first. */
export async function getDailyPhotos(userId: string) {
  return db.select({ id: dailyPhotos.id, fileId: dailyPhotos.fileId, date: dailyPhotos.date, series: dailyPhotos.series, candid: dailyPhotos.candid, caption: dailyPhotos.caption })
    .from(dailyPhotos).where(eq(dailyPhotos.userId, userId)).orderBy(desc(dailyPhotos.date), desc(dailyPhotos.createdAt));
}

/** Every recording, newest first, with the note it became. */
export async function getVoiceNotes(userId: string) {
  return db.select({ ...getTableColumns(voiceNotes), promotedNoteId: notes.id }).from(voiceNotes)
    .leftJoin(notes, and(eq(notes.id, voiceNotes.promotedNoteId), eq(notes.archived, false))) // a deleted entry no longer counts
    .where(eq(voiceNotes.userId, userId)).orderBy(desc(voiceNotes.createdAt));
}
