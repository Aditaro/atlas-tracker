import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { specialDays } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUniqueViolation } from "@/lib/db-errors";
import { isUuid } from "@/lib/ids";
import { userToday } from "@/lib/queries/today";
import { checkSpecialDay } from "@/lib/special-days";

/** Change one. The form always sends all of it. */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const checked = checkSpecialDay(await request.json().catch(() => null), userToday(user.timezone));
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
  const { kind, name, month, day, year } = checked.data;
  try {
    const rows = await db.update(specialDays).set({ kind, name, month, day, year }).where(and(eq(specialDays.id, id), eq(specialDays.userId, user.id))).returning({ id: specialDays.id });
    return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "You already have one with that name" }, { status: 409 });
    throw error;
  }
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(specialDays).where(and(eq(specialDays.id, id), eq(specialDays.userId, user.id))).returning({ id: specialDays.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
