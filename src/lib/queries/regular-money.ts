import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { billPayments, recurringBills, users } from "@/db/schema";
import { diffDays, type DateString } from "@/lib/dates";
import { billStatus, type RegularKind } from "@/lib/finance/bills";
import { userToday } from "@/lib/queries/today";

export type RegularItem = { id: string; name: string; kind: RegularKind; amountMinor: number; cadence: string; active: boolean; categoryId: string | null; dueOn: DateString; inDays: number; doneOn: DateString | null; rule: { cadence: "monthly" | "yearly"; dayOfMonth: number; monthOfYear: number | null }; /** Due dates already marked. */ done: DateString[] };

/** Salary, bills, subscriptions and SIPs with their next date, soonest first. `doneOn` is the last one marked, if recent enough to undo. */
export async function getRegularMoney(userId: string, today: DateString): Promise<RegularItem[]> {
  const found = await db.select({ bill: recurringBills, timezone: users.timezone }).from(recurringBills).innerJoin(users, eq(users.id, recurringBills.userId)).where(eq(recurringBills.userId, userId)).orderBy(asc(recurringBills.name));
  if (!found.length) return [];
  const bills = found.map((f) => f.bill), dayOf = (at: Date) => userToday(found[0].timezone, at);
  const payments = await db.select({ billId: billPayments.billId, dueOn: billPayments.dueOn, at: billPayments.createdAt }).from(billPayments)
    .where(and(inArray(billPayments.billId, bills.map((b) => b.id))));
  return bills.map((b) => {
    const mine = payments.filter((p) => p.billId === b.id);
    const rule = { cadence: b.cadence as "monthly" | "yearly", dayOfMonth: b.dayOfMonth, monthOfYear: b.monthOfYear };
    const s = billStatus(rule, new Set(mine.map((p) => p.dueOn)), today, dayOf(b.createdAt));
    const last = mine.sort((x, y) => y.at.getTime() - x.at.getTime())[0];
    return { id: b.id, name: b.name, kind: b.kind as RegularKind, amountMinor: b.amountMinor, cadence: b.cadence, active: b.active, categoryId: b.categoryId, dueOn: s.dueOn, inDays: s.inDays, doneOn: last && diffDays(today, dayOf(last.at)) <= 1 ? last.dueOn : null, rule, done: mine.map((p) => p.dueOn) };
  }).sort((x, y) => Number(!x.active) - Number(!y.active) || x.inDays - y.inDays);
}
