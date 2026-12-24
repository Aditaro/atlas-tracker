import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { eventPhotos, events, files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string; photoId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, photoId } = await ctx.params;
  if (!isUuid(id) || !isUuid(photoId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [row] = await db.select({ fileId: eventPhotos.fileId }).from(eventPhotos)
    .innerJoin(events, eq(events.id, eventPhotos.eventId))
    .where(and(eq(eventPhotos.id, photoId), eq(eventPhotos.eventId, id), eq(events.userId, user.id)));
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await db.delete(files).where(and(eq(files.id, row.fileId), eq(files.userId, user.id))); // cascades the photo row and bytes
  return NextResponse.json({ ok: true });
}
