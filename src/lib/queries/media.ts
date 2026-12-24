import "server-only";

import { and, count, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { mediaItems } from "@/db/schema";

type MediaItem = typeof mediaItems.$inferSelect;

/** How many titles there are of each type on each list. */
export async function getMediaTally(userId: string) {
  return db.select({ status: mediaItems.status, kind: mediaItems.kind, n: count() }).from(mediaItems).where(eq(mediaItems.userId, userId)).groupBy(mediaItems.status, mediaItems.kind);
}

/** One list, newest change first, optionally of one type. */
export async function getMediaList(userId: string, status: MediaItem["status"], kind?: MediaItem["kind"]) {
  return db.select().from(mediaItems)
    .where(and(eq(mediaItems.userId, userId), eq(mediaItems.status, status), kind ? eq(mediaItems.kind, kind) : undefined))
    .orderBy(desc(mediaItems.updatedAt), mediaItems.title);
}

export async function getMediaItem(userId: string, id: string): Promise<MediaItem | null> {
  const [item] = await db.select().from(mediaItems).where(and(eq(mediaItems.id, id), eq(mediaItems.userId, userId)));
  return item ?? null;
}

/** The AniList ids already here, so a search or an import can say so. */
export async function getOwnedAnilistIds(userId: string): Promise<number[]> {
  const rows = await db.select({ id: mediaItems.anilistId }).from(mediaItems).where(and(eq(mediaItems.userId, userId), isNotNull(mediaItems.anilistId)));
  return rows.map((r) => r.id!);
}
