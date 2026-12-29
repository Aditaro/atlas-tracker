import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { dailyPhotos, files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { isUuid } from "@/lib/ids";

const patch = z.object({ series: z.string().trim().max(60).nullable(), caption: z.string().trim().max(500).nullable() }).partial().refine((v) => Object.keys(v).length > 0);

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = patch.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form" }, { status: 400 });
  const set = { ...parsed.data, ...(parsed.data.series === "" ? { series: null } : {}) };
  try {
    const rows = await db.update(dailyPhotos).set(set).where(and(eq(dailyPhotos.id, id), eq(dailyPhotos.userId, user.id))).returning({ id: dailyPhotos.id });
    return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "That set already has a photo for that day" }, { status: 409 });
    throw error;
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [photo] = await db.select({ fileId: dailyPhotos.fileId }).from(dailyPhotos).where(and(eq(dailyPhotos.id, id), eq(dailyPhotos.userId, user.id)));
  if (!photo) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await db.delete(files).where(and(eq(files.id, photo.fileId), eq(files.userId, user.id))); // cascades photo + blob
  return NextResponse.json({ ok: true });
}
