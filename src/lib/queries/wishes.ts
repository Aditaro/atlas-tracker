import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { transactions, userPreferences, wishes } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import { planWishes, type WishPlan } from "@/lib/finance/wishes";

export type WishRow = { id: string; name: string; priceMinor: number; savedMinor: number; wantBy: DateString | null; categoryId: string | null; note: string | null } & WishPlan;

/** What goes towards the wish list each month. */
export async function getWishMonthly(userId: string): Promise<number | null> {
  const [row] = await db.select({ monthly: userPreferences.wishMonthlyMinor }).from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1);
  return row?.monthly ?? null;
}

/** The list in the order it is being saved for, each with when it can be bought, and what has been bought already. */
export async function getWishes(userId: string, today: DateString) {
  const [rows, [preferences]] = await Promise.all([
    db.select({ wish: wishes, boughtOn: transactions.date, paidMinor: transactions.amountMinor }).from(wishes)
      .leftJoin(transactions, eq(transactions.id, wishes.transactionId))
      .where(eq(wishes.userId, userId)).orderBy(asc(wishes.sort), asc(wishes.createdAt)),
    db.select({ monthly: userPreferences.wishMonthlyMinor }).from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1),
  ]);
  const monthlyMinor = preferences?.monthly ?? null;
  const wanted = rows.filter((r) => !r.boughtOn).map((r) => r.wish);
  const plans = planWishes(wanted, monthlyMinor, today);
  return {
    monthlyMinor,
    wanted: wanted.map((w, i): WishRow => ({ id: w.id, name: w.name, priceMinor: w.priceMinor, savedMinor: w.savedMinor, wantBy: w.wantBy, categoryId: w.categoryId, note: w.note, ...plans[i] })),
    bought: rows.flatMap((r) => (r.boughtOn ? [{ id: r.wish.id, name: r.wish.name, date: r.boughtOn, paidMinor: -(r.paidMinor ?? 0) }] : [])).sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export async function ownedWish(userId: string, id: string) {
  const [wish] = await db.select().from(wishes).where(and(eq(wishes.id, id), eq(wishes.userId, userId))).limit(1);
  return wish ?? null;
}
