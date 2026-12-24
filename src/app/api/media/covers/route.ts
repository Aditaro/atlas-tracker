import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { fileBlobs, files, mediaItems } from "@/db/schema";
import { AnilistError, anilistCovers } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { sniffFile } from "@/lib/file-sniff";

/** Save the next few missing covers onto this device. The page repeats until none are left. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const missing = and(eq(mediaItems.userId, user.id), isNotNull(mediaItems.anilistId), isNull(mediaItems.coverFileId));
  const rows = await db.select({ id: mediaItems.id, anilistId: mediaItems.anilistId }).from(mediaItems).where(missing).orderBy(sql`random()`).limit(25);
  if (!rows.length) return NextResponse.json({ saved: 0 });
  let covers: Map<number, Buffer>;
  try { covers = await anilistCovers(rows.map((r) => r.anilistId!)); } catch (error) {
    if (error instanceof AnilistError) return NextResponse.json({ error: error.message }, { status: 502 });
    throw error;
  }
  let saved = 0;
  for (const row of rows) {
    const data = covers.get(row.anilistId!);
    const kind = data && sniffFile(data);
    if (!data || kind?.kind !== "photo") continue;
    await db.transaction(async (tx) => {
      const [file] = await tx.insert(files).values({ userId: user.id, kind: "photo", mime: kind.mime, sizeBytes: data.length }).returning({ id: files.id });
      await tx.insert(fileBlobs).values({ fileId: file.id, data });
      const done = await tx.update(mediaItems).set({ coverFileId: file.id }).where(and(missing, inArray(mediaItems.id, [row.id]))).returning({ id: mediaItems.id });
      if (done.length) saved++; else await tx.delete(files).where(eq(files.id, file.id)); // another tab got there first
    });
  }
  return NextResponse.json({ saved });
}
