import "server-only";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { budgets, categories, investmentEntries, investments } from "@/db/schema";
import { addMonths, startOfMonth, type DateString } from "@/lib/dates";
import { growth, investmentSummary, portfolio } from "@/lib/finance/bills";
import { getMoneyTags } from "@/lib/queries/finance";

export type MoneyChoices = { investments: { id: string; name: string }[]; budgets: { id: string; name: string }[]; /** The ones you have used most in the last three months. */ tags: string[] };

/** What the quick form offers: where money can go in, and which budgets a purchase can count towards. */
export async function getMoneyChoices(userId: string, today: DateString): Promise<MoneyChoices> {
  const [into, towards, tags] = await Promise.all([
    db.select({ id: investments.id, name: investments.name }).from(investments).where(and(eq(investments.userId, userId), eq(investments.archived, false))).orderBy(asc(investments.createdAt)),
    db.selectDistinct({ id: categories.id, name: categories.name }).from(budgets).innerJoin(categories, eq(categories.id, budgets.categoryId))
      .where(and(eq(budgets.userId, userId), eq(budgets.period, "monthly"), sql`${budgets.endsOn} is null`, eq(categories.archived, false))).orderBy(asc(categories.name)),
    getMoneyTags(userId, addMonths(today, -3)),
  ]);
  return { investments: into, budgets: towards, tags: tags.slice(0, 6) };
}

/** The investment of that name, started or brought back if need be. Runs inside the caller's transaction. */
export async function investmentNamed(tx: Pick<typeof db, "insert" | "update">, userId: string, name: string, kind: "sip" | "other") {
  await tx.insert(investments).values({ userId, name, kind }).onConflictDoNothing();
  const [row] = await tx.update(investments).set({ archived: false }).where(and(eq(investments.userId, userId), sql`lower(${investments.name}) = lower(${name})`)).returning({ id: investments.id, name: investments.name });
  return row;
}

/** Investments in use, by name, for a picker. */
export async function getInvestmentChoices(userId: string): Promise<{ id: string; name: string }[]> {
  return db.select({ id: investments.id, name: investments.name }).from(investments).where(and(eq(investments.userId, userId), eq(investments.archived, false))).orderBy(asc(investments.name));
}

export async function getInvestments(userId: string, today: DateString) {
  const list = await db.select().from(investments).where(eq(investments.userId, userId)).orderBy(asc(investments.archived), desc(investments.createdAt));
  const entries = list.length ? await db.select().from(investmentEntries).where(inArray(investmentEntries.investmentId, list.map((i) => i.id))).orderBy(desc(investmentEntries.date), desc(investmentEntries.createdAt)) : [];
  const each = list.map((i) => ({ ...i, ...investmentSummary(entries.filter((e) => e.investmentId === i.id)) }));
  const held = each.filter((i) => !i.archived);
  // Money that went through an account is deleted there, with its payment. Only what was typed in here can go from here.
  const paid = new Set((await db.execute<{ id: string }>(sql`
    select t.id from transactions t where t.user_id = ${userId} and t.invested
    union select p.investment_entry_id from bill_payments p join recurring_bills b on b.id = p.bill_id where b.user_id = ${userId} and p.investment_entry_id is not null`)).map((r) => r.id));
  return { each: each.map((i) => ({ ...i, typed: entries.filter((e) => e.investmentId === i.id && !paid.has(e.id)) })), total: portfolio(held), growth: growth(held.map((i) => entries.filter((e) => e.investmentId === i.id)), today) };
}

/**
 * What went in, for each of the `count` months up to `last`, oldest first. A payment and the contribution made
 * with it are the same money, so a contribution only counts by itself when no payment stands behind it.
 */
export async function getInvestedByMonth(userId: string, last: DateString, count: number): Promise<{ month: DateString; amountMinor: number }[]> {
  const months = Array.from({ length: count }, (_, i) => addMonths(startOfMonth(last), i - count + 1));
  const rows = await db.execute<{ month: DateString; amount: number }>(sql`
    select to_char(date, 'YYYY-MM-01') as month, sum(amount)::int as amount from (
      select date, -amount_minor as amount from transactions where user_id = ${userId} and invested
      union all
      select e.date, e.amount_minor from investment_entries e join investments i on i.id = e.investment_id
      where i.user_id = ${userId} and e.kind = 'contribution'
        and not exists (select 1 from transactions t where t.id = e.id and t.invested)
        and not exists (select 1 from bill_payments p where p.investment_entry_id = e.id and p.transaction_id is not null)
    ) x where date >= ${months[0]}::date and date < ${addMonths(startOfMonth(last), 1)}::date group by 1`);
  const by = new Map(rows.map((r) => [r.month, Number(r.amount)]));
  return months.map((month) => ({ month, amountMinor: by.get(month) ?? 0 }));
}
