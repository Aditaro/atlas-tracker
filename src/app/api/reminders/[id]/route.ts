import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { reminders } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { reminderPatchSchema } from "@/lib/reminder-schemas";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
  const parsed = reminderPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the reminder" }, { status: 400 });
  const rows = await db.update(reminders).set(parsed.data)
    .where(and(eq(reminders.id, id), eq(reminders.userId, user.id))).returning({ id: reminders.id });
  if (rows.length === 0) return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
  const rows = await db.delete(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, user.id))).returning({ id: reminders.id });
  if (rows.length === 0) return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
