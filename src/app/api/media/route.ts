import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { mediaItems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { mediaInputSchema, withStatusDates } from "@/lib/media-shared";
import { userToday } from "@/lib/queries/today";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = mediaInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { id: clientId, ...input } = parsed.data;
  const values = withStatusDates(input, { startedOn: null, finishedOn: null }, userToday(user.timezone));
  const id = clientId ?? newId();
  const [row] = await db.insert(mediaItems).values({ ...values, id, userId: user.id }).onConflictDoNothing().returning({ id: mediaItems.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: mediaItems.id }).from(mediaItems).where(and(eq(mediaItems.id, id), eq(mediaItems.userId, user.id))).limit(1);
  if (mine) return NextResponse.json({ id: mine.id, replayed: true });
  return NextResponse.json({ error: "Could not save" }, { status: 409 });
}
