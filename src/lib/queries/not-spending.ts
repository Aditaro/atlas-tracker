import "server-only";

import { sql } from "drizzle-orm";
import { transactions } from "@/db/schema";

/**
 * Set when money moved without being earned or spent: both halves of a transfer, or a payment into an
 * investment. Every total of "in" and "out" reads this one definition, so they can't disagree.
 */
export const notSpending = sql<string | null>`coalesce(${transactions.transferGroupId}, case when ${transactions.invested} then ${transactions.id} end)`;
