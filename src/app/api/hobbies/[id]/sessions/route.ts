import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { hobbies, hobbySessions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid, newId } from "@/lib/ids";
import { hobbySessionSchema } from "@/lib/mind-shared";

/** Log a session. Optional by design: a hobby is still "done today" with just a date. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = hobbySessionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const [hobby] = await db.select({ id: hobbies.id }).from(hobbies).where(and(eq(hobbies.id, id), eq(hobbies.userId, user.id))).limit(1);
  if (!hobby) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const sid = parsed.data.id ?? newId();
  const [row] = await db.insert(hobbySessions).values({ id: sid, hobbyId: id, date: parsed.data.date, minutes: parsed.data.minutes, note: parsed.data.note }).onConflictDoNothing().returning({ id: hobbySessions.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: hobbySessions.id }).from(hobbySessions).where(and(eq(hobbySessions.id, sid), eq(hobbySessions.hobbyId, id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "Could not save" }, { status: 409 });
}
