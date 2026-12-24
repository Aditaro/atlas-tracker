import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { files, mediaItems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { mediaPatchSchema, withStatusDates } from "@/lib/media-shared";
import { userToday } from "@/lib/queries/today";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = mediaPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const [existing] = await db.select({ status: mediaItems.status, startedOn: mediaItems.startedOn, finishedOn: mediaItems.finishedOn }).from(mediaItems)
    .where(and(eq(mediaItems.id, id), eq(mediaItems.userId, user.id))).limit(1);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const patch = withStatusDates(parsed.data, existing, userToday(user.timezone));
  // The merged dates must still be in order (the DB enforces it too; this gives a clean 400).
  const startedOn = patch.startedOn !== undefined ? patch.startedOn : existing.startedOn;
  const finishedOn = patch.finishedOn !== undefined ? patch.finishedOn : existing.finishedOn;
  if (startedOn && finishedOn && finishedOn < startedOn) return NextResponse.json({ error: "Finished can't be before started" }, { status: 400 });
  await db.update(mediaItems).set({ ...patch, updatedAt: new Date() }).where(and(eq(mediaItems.id, id), eq(mediaItems.userId, user.id)));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(mediaItems).where(and(eq(mediaItems.id, id), eq(mediaItems.userId, user.id))).returning({ cover: mediaItems.coverFileId });
  if (rows[0]?.cover) await db.delete(files).where(and(eq(files.id, rows[0].cover), eq(files.userId, user.id)));
  if (rows.length === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
