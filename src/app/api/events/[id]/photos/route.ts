import { and, count, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { eventPhotos, events } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { storeUpload } from "@/lib/file-store";
import { isUuid, newId } from "@/lib/ids";

const MAX_PER_EVENT = 40;

/** The client names the photo, so a retry after a lost reply finds the first one instead of storing it twice. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  const [event] = await db.select({ id: events.id }).from(events).where(and(eq(events.id, id), eq(events.userId, user.id))).limit(1);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Choose a photo" }, { status: 400 });

  const given = form.get("id");
  const photoId = isUuid(given) ? given : newId();
  const out = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${photoId}))`);
    const [existing] = await tx.select({ eventId: eventPhotos.eventId }).from(eventPhotos).where(eq(eventPhotos.id, photoId));
    if (existing) return existing.eventId === id ? { id: photoId, replayed: true } : { error: "Could not save", status: 409 };
    const [{ n }] = await tx.select({ n: count() }).from(eventPhotos).where(eq(eventPhotos.eventId, id));
    if (n >= MAX_PER_EVENT) return { error: `An event holds at most ${MAX_PER_EVENT} photos`, status: 409 };
    const stored = await storeUpload(tx, user.id, form.get("file"), "photo");
    if ("error" in stored) return stored;
    const [row] = await tx.insert(eventPhotos).values({ id: photoId, eventId: id, fileId: stored.id }).returning({ id: eventPhotos.id });
    return { id: row.id };
  });
  if ("error" in out) return NextResponse.json({ error: out.error }, { status: out.status });
  return NextResponse.json(out, { status: "replayed" in out ? 200 : 201 });
}
