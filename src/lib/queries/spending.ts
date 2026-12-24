import "server-only";

import { and, desc, eq, gte, isNull, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, transactions } from "@/db/schema";
import type { DateString } from "@/lib/dates";
import type { Spend } from "@/lib/finance/spending";
import { notSpending } from "@/lib/queries/not-spending";

/** What you spent between two days, newest first; no `from` means since the beginning. */
export function getSpending(userId: string, from: DateString | null, to: DateString): Promise<Spend[]> {
  return db
    .select({ id: transactions.id, date: transactions.date, amountMinor: sql<number>`-${transactions.amountMinor}`.mapWith(Number), categoryId: transactions.categoryId, categoryName: categories.name, payee: transactions.payee, tags: transactions.tags })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(transactions.userId, userId), isNull(notSpending), lt(transactions.amountMinor, 0), from ? gte(transactions.date, from) : undefined, lte(transactions.date, to)))
    .orderBy(desc(transactions.date), desc(transactions.createdAt));
}
