import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { transactions, wishes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { signedAmount } from "@/lib/finance/shared";
import { wishBuySchema } from "@/lib/finance/wishes";
import { isUuid } from "@/lib/ids";
import { ownedAccountIds } from "@/lib/queries/finance";
import { ownedWish } from "@/lib/queries/wishes";
import { userToday } from "@/lib/queries/today";

/** "Bought it": records the purchase as normal spending and ticks the wish off. Both or neither, and once. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id) || !(await ownedWish(user.id, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = wishBuySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the amount" }, { status: 400 });
  const { id: purchaseId, accountId, amountMinor } = parsed.data;
  if (!(await ownedAccountIds(user.id, [accountId])).has(accountId)) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  const result = await db.transaction(async (tx) => {
    // Locked, so a double tap waits here and then sees the first one's purchase.
    const [wish] = await tx.select().from(wishes).where(and(eq(wishes.id, id), eq(wishes.userId, user.id))).for("update");
    if (!wish) return 404;
    if (wish.transactionId) return wish.transactionId === purchaseId ? 200 : 409;
    const [bought] = await tx.insert(transactions).values({ id: purchaseId, userId: user.id, accountId, date: userToday(user.timezone), amountMinor: signedAmount("expense", amountMinor), payee: wish.name, categoryId: wish.categoryId, tags: ["wish list"] }).onConflictDoNothing().returning({ id: transactions.id });
    if (!bought) return 409;
    await tx.update(wishes).set({ transactionId: purchaseId }).where(eq(wishes.id, id));
    return 201;
  });
  if (result === 404) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (result === 409) return NextResponse.json({ error: "That one is already bought" }, { status: 409 });
  return NextResponse.json({ transactionId: purchaseId }, { status: result });
}

/** Undo: the purchase goes, and the wish returns to the list on its own. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  const wish = isUuid(id) ? await ownedWish(user.id, id) : null;
  if (!wish?.transactionId) return NextResponse.json({ error: "Nothing to undo" }, { status: 404 });
  await db.delete(transactions).where(and(eq(transactions.id, wish.transactionId), eq(transactions.userId, user.id)));
  return NextResponse.json({ ok: true });
}
