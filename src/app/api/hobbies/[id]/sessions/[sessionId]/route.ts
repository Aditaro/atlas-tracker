import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { hobbies, hobbySessions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string; sessionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, sessionId } = await ctx.params;
  if (!isUuid(id) || !isUuid(sessionId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [hobby] = await db.select({ id: hobbies.id }).from(hobbies).where(and(eq(hobbies.id, id), eq(hobbies.userId, user.id))).limit(1);
  if (!hobby) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(hobbySessions).where(and(eq(hobbySessions.id, sessionId), eq(hobbySessions.hobbyId, id))).returning({ id: hobbySessions.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
