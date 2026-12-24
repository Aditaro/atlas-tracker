import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { investmentEntries, investments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string; entryId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, entryId } = await ctx.params;
  if (!isUuid(id) || !isUuid(entryId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [inv] = await db.select({ id: investments.id }).from(investments).where(and(eq(investments.id, id), eq(investments.userId, user.id))).limit(1);
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(investmentEntries).where(and(eq(investmentEntries.id, entryId), eq(investmentEntries.investmentId, id))).returning({ id: investmentEntries.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
