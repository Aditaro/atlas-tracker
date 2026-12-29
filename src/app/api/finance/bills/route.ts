import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { investments, recurringBills } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { billSchema } from "@/lib/finance/bill-schemas";
import { newId } from "@/lib/ids";
import { ownedAccountIds, ownsCategory } from "@/lib/queries/finance";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = billSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { id: clientId, ...v } = parsed.data;
  if (!(await ownedAccountIds(user.id, [v.accountId])).has(v.accountId)) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  if (v.categoryId && !(await ownsCategory(user.id, v.categoryId))) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  if (v.investmentId) {
    const [mine] = await db.select({ id: investments.id }).from(investments).where(and(eq(investments.id, v.investmentId), eq(investments.userId, user.id)));
    if (!mine) return NextResponse.json({ error: "Investment not found" }, { status: 404 });
  }
  const id = clientId ?? newId();
  const [row] = await db.insert(recurringBills).values({ ...v, id, userId: user.id }).onConflictDoNothing().returning({ id: recurringBills.id });
  if (row) return NextResponse.json({ id: row.id }, { status: 201 });
  const [mine] = await db.select({ id: recurringBills.id }).from(recurringBills).where(and(eq(recurringBills.id, id), eq(recurringBills.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id: mine.id, replayed: true }) : NextResponse.json({ error: "Could not save" }, { status: 409 });
}
