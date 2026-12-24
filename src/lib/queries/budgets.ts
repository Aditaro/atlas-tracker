import "server-only";

import { and, asc, eq, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { notSpending } from "@/lib/queries/not-spending";
import { budgets, categories, transactions } from "@/db/schema";
import { addMonths, endOfMonth, startOfMonth, type DateString } from "@/lib/dates";
import { baselineSaving, budgetStatus, type BudgetStatus } from "@/lib/finance/budgets";
import { summarise, type SummaryTransaction } from "@/lib/finance/summary";

export type BudgetLine = {
  categoryId: string;
  name: string;
  budgetId: string | null;
  budgetMinor: number | null;
  spentMinor: number;
  status: BudgetStatus | null;
};

/** Every expense category with its standing monthly budget (if any) and the month's spend. */
export async function getBudgetLines(userId: string, month: DateString, today: DateString): Promise<BudgetLine[]> {
  const [cats, budgetRows, spend] = await Promise.all([
    db.select({ id: categories.id, name: categories.name }).from(categories)
      .where(and(eq(categories.userId, userId), eq(categories.kind, "expense"), eq(categories.archived, false))).orderBy(asc(categories.sort), asc(categories.name)),
    db.select().from(budgets).where(and(eq(budgets.userId, userId), eq(budgets.period, "monthly"), lte(budgets.startsOn, endOfMonth(month)), or(isNull(budgets.endsOn), gte(budgets.endsOn, month)))),
    db.select({ categoryId: transactions.categoryId, spent: sql<number>`coalesce(-sum(${transactions.amountMinor}), 0)::int` }).from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(notSpending), lt(transactions.amountMinor, 0), gte(transactions.date, month), lte(transactions.date, endOfMonth(month))))
      .groupBy(transactions.categoryId),
  ]);
  const spentBy = new Map(spend.map((s) => [s.categoryId, s.spent]));
  const budgetBy = new Map(budgetRows.map((b) => [b.categoryId, b]));
  return cats.map((c) => {
    const b = budgetBy.get(c.id);
    const spentMinor = spentBy.get(c.id) ?? 0;
    return {
      categoryId: c.id, name: c.name, budgetId: b?.id ?? null, budgetMinor: b?.amountMinor ?? null, spentMinor,
      status: b ? budgetStatus({ budgetMinor: b.amountMinor, spentMinor, month, today }) : null,
    };
  });
}

/** Mean net (income − spend, transfers excluded) of up to the last 3 complete months that have any activity. */
export async function getBaselineSaving(userId: string, today: DateString): Promise<number> {
  const first = addMonths(startOfMonth(today), -3);
  const rows = await db.select({ date: transactions.date, amountMinor: transactions.amountMinor, transferGroupId: notSpending, accountId: transactions.accountId, categoryId: transactions.categoryId })
    .from(transactions).where(and(eq(transactions.userId, userId), gte(transactions.date, first), lt(transactions.date, startOfMonth(today))));
  const nets: number[] = [];
  for (let i = 3; i >= 1; i--) {
    const m = addMonths(startOfMonth(today), -i);
    const inMonth = rows.filter((r) => r.date >= m && r.date <= endOfMonth(m)) as SummaryTransaction[];
    if (inMonth.length) nets.push(summarise(inMonth).netMinor);
  }
  return baselineSaving(nets);
}
