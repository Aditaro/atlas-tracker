import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { hobbies } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { forgetSource } from "@/lib/queries/forget-source";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = z.object({ archived: z.boolean() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const rows = await db.update(hobbies).set({ archived: parsed.data.archived }).where(and(eq(hobbies.id, id), eq(hobbies.userId, user.id))).returning({ id: hobbies.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}

/** Delete for good. Sessions cascade; goal links to the hobby are removed too. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const deleted = await db.transaction(async (tx) => {
    const rows = await tx.delete(hobbies).where(and(eq(hobbies.id, id), eq(hobbies.userId, user.id))).returning({ id: hobbies.id });
    if (rows.length === 0) return false;
    await forgetSource(tx, "hobby", id);
    return true;
  });
  return deleted ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
