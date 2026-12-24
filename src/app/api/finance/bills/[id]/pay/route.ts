import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { billPayments, categories, investmentEntries, recurringBills, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { diffDays, isValidDateString } from "@/lib/dates";
import { dueDates, EARLY_DAYS } from "@/lib/finance/bills";
import { isUuid, newId } from "@/lib/ids";
import { investmentNamed } from "@/lib/queries/investments";
import { userToday } from "@/lib/queries/today";

class AlreadyDone extends Error {}
const body = z.object({
  dueOn: z.string().refine(isValidDateString),
  /** What it really was this time, when that differs (a bonus, a changed price). */
  amountMinor: z.number().int().positive().max(2_000_000_000).optional(),
});

async function owned(userId: string, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return null;
  const [bill] = await db.select().from(recurringBills).where(and(eq(recurringBills.id, id), eq(recurringBills.userId, userId))).limit(1);
  return bill ?? null;
}

/**
 * "Got it", "Paid" or "Invested" for one due date: records the money as a normal transaction (in for a
 * salary, out for the rest) and, for a SIP, the contribution. Together or not at all, and once per date.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const bill = await owned(user.id, ctx);
  if (!bill || !isUuid(bill.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the date and amount" }, { status: 400 });
  const { dueOn, amountMinor = bill.amountMinor } = parsed.data;
  const rule = { cadence: bill.cadence as "monthly" | "yearly", dayOfMonth: bill.dayOfMonth, monthOfYear: bill.monthOfYear };
  if (!dueDates(rule, dueOn, dueOn).includes(dueOn)) return NextResponse.json({ error: "That isn't a due date for this" }, { status: 400 });
  const date = userToday(user.timezone);
  if (diffDays(dueOn, date) > EARLY_DAYS) return NextResponse.json({ error: "That one isn't due for a while" }, { status: 409 });
  try {
    const txId = newId();
    await db.transaction(async (tx) => {
      const [paid] = await tx.insert(billPayments).values({ billId: bill.id, dueOn }).onConflictDoNothing().returning({ id: billPayments.id });
      if (!paid) throw new AlreadyDone();
      // A subscription with no category counts towards a "Subscriptions" budget, if you keep one.
      await tx.insert(transactions).values({ id: txId, userId: user.id, accountId: bill.accountId, date, amountMinor: bill.kind === "salary" ? amountMinor : -amountMinor, payee: bill.name, categoryId: bill.categoryId ?? (bill.kind === "subscription" ? sql`(select ${categories.id} from ${categories} where ${categories.userId} = ${user.id} and ${categories.kind} = 'expense' and lower(${categories.name}) = 'subscriptions' limit 1)` : null), source: "recurring", invested: bill.kind === "sip" });
      // A SIP that names no investment gets one of its own, so what you put in always shows in your total.
      const into = bill.kind === "sip" ? bill.investmentId ?? (await investmentNamed(tx, user.id, bill.name, "sip")).id : null, entryId = into ? newId() : null;
      if (into && !bill.investmentId) await tx.update(recurringBills).set({ investmentId: into }).where(eq(recurringBills.id, bill.id));
      if (into && entryId) await tx.insert(investmentEntries).values({ id: entryId, investmentId: into, date, kind: "contribution", amountMinor });
      await tx.update(billPayments).set({ transactionId: txId, investmentEntryId: entryId }).where(eq(billPayments.id, paid.id));
    });
    return NextResponse.json({ transactionId: txId }, { status: 201 });
  } catch (e) {
    if (e instanceof AlreadyDone) return NextResponse.json({ error: "That one is already done" }, { status: 409 });
    throw e;
  }
}

/** Undo a tap: takes back the transaction, the contribution and the mark. */
export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const bill = await owned(user.id, ctx);
  if (!bill || !isUuid(bill.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = body.pick({ dueOn: true }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the date" }, { status: 400 });
  const undone = await db.transaction(async (tx) => {
    const [paid] = await tx.delete(billPayments).where(and(eq(billPayments.billId, bill.id), eq(billPayments.dueOn, parsed.data.dueOn))).returning();
    if (paid?.transactionId) await tx.delete(transactions).where(and(eq(transactions.id, paid.transactionId), eq(transactions.userId, user.id)));
    if (paid?.investmentEntryId) await tx.delete(investmentEntries).where(eq(investmentEntries.id, paid.investmentEntryId));
    return Boolean(paid);
  });
  return undone ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Nothing to undo" }, { status: 404 });
}
