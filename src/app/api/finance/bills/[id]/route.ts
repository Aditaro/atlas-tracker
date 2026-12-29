import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { recurringBills } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { billSchema } from "@/lib/finance/bill-schemas";
import { isUuid } from "@/lib/ids";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = z.object({ active: z.boolean().optional(), amountMinor: billSchema.shape.amountMinor.optional() }).refine((v) => v.active !== undefined || v.amountMinor !== undefined).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the request" }, { status: 400 });
  const rows = await db.update(recurringBills).set(parsed.data).where(and(eq(recurringBills.id, id), eq(recurringBills.userId, user.id))).returning({ id: recurringBills.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(recurringBills).where(and(eq(recurringBills.id, id), eq(recurringBills.userId, user.id))).returning({ id: recurringBills.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
