import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { investmentEntries, investments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { entrySchema } from "@/lib/finance/bills";
import { isUuid, newId } from "@/lib/ids";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = entrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isValidDateString(parsed.data.date)) return NextResponse.json({ error: "Check the form" }, { status: 400 });
  const [inv] = await db.select({ id: investments.id }).from(investments).where(and(eq(investments.id, id), eq(investments.userId, user.id))).limit(1);
  if (!inv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { id: clientId, ...v } = parsed.data;
  const eid = clientId ?? newId();
  const [row] = await db.insert(investmentEntries).values({ ...v, id: eid, investmentId: id }).onConflictDoNothing().returning({ id: investmentEntries.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: investmentEntries.id }).from(investmentEntries).where(and(eq(investmentEntries.id, eid), eq(investmentEntries.investmentId, id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "Could not save" }, { status: 409 });
}
