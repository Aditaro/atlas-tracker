import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { investmentEntries, investments, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { investSchema } from "@/lib/finance/bills";
import { signedAmount } from "@/lib/finance/shared";
import { ownedAccountIds } from "@/lib/queries/finance";

class NotYours extends Error {}

/**
 * Money put into an investment: it leaves the account and lands in the investment, or neither happens.
 * Both rows share the id the client sent, so a repeat changes nothing and deleting the entry takes both back.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = investSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter an amount and say which investment" }, { status: 400 });
  const { id, date, amountMinor, accountId, investmentId, name } = parsed.data;
  if (!(await ownedAccountIds(user.id, [accountId])).has(accountId)) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  try {
    const saved = await db.transaction(async (tx) => {
      const find = () => tx.select({ id: investments.id, name: investments.name }).from(investments)
        .where(and(eq(investments.userId, user.id), name ? sql`lower(${investments.name}) = lower(${name})` : eq(investments.id, investmentId!))).limit(1);
      let [into] = await find();
      if (!into && name) {
        await tx.insert(investments).values({ userId: user.id, name, kind: "other" }).onConflictDoNothing();
        [into] = await find();
      }
      if (!into) throw new NotYours();
      if (name) await tx.update(investments).set({ archived: false }).where(eq(investments.id, into.id));
      const [row] = await tx.insert(transactions).values({ id, userId: user.id, accountId, date, amountMinor: signedAmount("expense", amountMinor), payee: into.name, invested: true }).onConflictDoNothing().returning({ id: transactions.id });
      if (!row) return false;
      await tx.insert(investmentEntries).values({ id, investmentId: into.id, date, kind: "contribution", amountMinor });
      return true;
    });
    if (saved) return NextResponse.json({ id }, { status: 201 });
  } catch (e) {
    if (e instanceof NotYours) return NextResponse.json({ error: "Investment not found" }, { status: 404 });
    throw e;
  }
  const [mine] = await db.select({ id: transactions.id }).from(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id))).limit(1);
  return mine ? NextResponse.json({ id, replayed: true }) : NextResponse.json({ error: "That didn't save. Try again." }, { status: 409 });
}
