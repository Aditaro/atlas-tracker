import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { billPayments, investmentEntries, investments, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import {
  directionOf,
  signedAmount,
  transactionPatchSchema,
} from "@/lib/finance/shared";
import { transferLegsByDirection } from "@/lib/finance/transfer";
import { ownedAccountIds, ownsCategory } from "@/lib/queries/finance";

/** The contribution saved with a logged investment: it has the transaction's own id, and must be this person's. */
const loggedWith = (id: string, userId: string) =>
  and(eq(investmentEntries.id, id), inArray(investmentEntries.investmentId, db.select({ id: investments.id }).from(investments).where(eq(investments.userId, userId))));

/**
 * Correct a transaction.
 *
 * On a transfer leg, the fields that describe the MOVEMENT — date, amount and
 * note — are written to both legs, each keeping its own sign. Editing one side
 * of a transfer to ₹6,000 and leaving the other at ₹5,000 would silently
 * conjure ₹1,000 into existence, and the only sign of it would be a balance
 * that no longer matches the bank.
 *
 * The account is per-leg: "I moved it from the other card" changes one side.
 */
export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  const parsed = transactionPatchSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const patch = parsed.data;

  const [existing] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  if (patch.accountId && patch.accountId !== existing.accountId) {
    const owned = await ownedAccountIds(user.id, [patch.accountId]);
    if (owned.size !== 1) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
  }

  if (patch.categoryId && !(await ownsCategory(user.id, patch.categoryId))) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  const now = new Date();

  if (existing.transferGroupId) {
    const legs = await db
      .select({
        id: transactions.id,
        accountId: transactions.accountId,
        amountMinor: transactions.amountMinor,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          eq(transactions.transferGroupId, existing.transferGroupId),
        ),
      );

    /*
     * The two sides are identified by SIGN, not by which one you happened to
     * open. A leg has no inherent from-ness, so an edit expressed as "set this
     * leg's account" can put both legs on the same account — and then the
     * transfer moves nothing, the pair still nets to zero so net worth hides
     * it, and the account it should have left is quietly short.
     */
    const transfer = transferLegsByDirection(legs);

    // The create route writes both legs atomically, but do not silently
    // "repair" an older/manual malformed group by editing only part of it.
    // A clear conflict gives the owner a chance to inspect the ledger instead
    // of hiding a balance discrepancy behind a successful response.
    if (!transfer) {
      return NextResponse.json(
        { error: "This transfer is incomplete and cannot be edited safely." },
        { status: 409 },
      );
    }

    const nextFrom = patch.fromAccountId ?? transfer.from.accountId;
    const nextTo = patch.toAccountId ?? transfer.to.accountId;
    if (nextFrom && nextTo && nextFrom === nextTo) {
      return NextResponse.json(
        { error: "A transfer needs two different accounts" },
        { status: 400 },
      );
    }

    const requested = [patch.fromAccountId, patch.toAccountId].filter(
      (value): value is string => typeof value === "string",
    );
    if (requested.length > 0) {
      const owned = await ownedAccountIds(user.id, requested);
      if (owned.size !== new Set(requested).size) {
        return NextResponse.json({ error: "Account not found" }, { status: 404 });
      }
    }

    await db.transaction(async (tx) => {
      for (const leg of legs) {
        // Each leg keeps its own direction: the one that was negative stays
        // negative. Copying a signed amount across would put both legs on the
        // same side and make the pair stop netting to zero.
        const amountMinor =
          patch.amountMinor === undefined
            ? leg.amountMinor
            : signedAmount(directionOf(leg.amountMinor), patch.amountMinor);

        const accountId =
          leg.amountMinor < 0 ? patch.fromAccountId : patch.toAccountId;

        await tx
          .update(transactions)
          .set({
            ...(patch.date ? { date: patch.date } : {}),
            amountMinor,
            ...(patch.note !== undefined ? { note: patch.note || null } : {}),
            ...(accountId ? { accountId } : {}),
            ...(patch.cleared !== undefined && leg.id === id
              ? { cleared: patch.cleared }
              : {}),
            updatedAt: now,
          })
          .where(
            and(eq(transactions.id, leg.id), eq(transactions.userId, user.id)),
          );
      }
    });

    return NextResponse.json({ id, transferGroupId: existing.transferGroupId });
  }

  /*
   * Direction and magnitude arrive separately, so an amount alone keeps the
   * side it was on. Sending 500 to fix a typo must not turn a ₹500 expense
   * into ₹500 of income.
   */
  const direction = patch.direction ?? directionOf(existing.amountMinor);
  const magnitude = patch.amountMinor ?? Math.abs(existing.amountMinor);

  const row = await db.transaction(async (tx) => {
    // A SIP's contribution is the same money: correct one and the other follows.
    const [mark] = await tx.select({ entryId: billPayments.investmentEntryId }).from(billPayments).where(eq(billPayments.transactionId, id));
    const contribution = { amountMinor: magnitude, ...(patch.date ? { date: patch.date } : {}) };
    if (mark?.entryId) await tx.update(investmentEntries).set(contribution).where(eq(investmentEntries.id, mark.entryId));
    else if (existing.invested) await tx.update(investmentEntries).set(contribution).where(loggedWith(id, user.id));
    const [saved] = await tx
    .update(transactions)
    .set({
      ...(patch.date ? { date: patch.date } : {}),
      ...(patch.accountId ? { accountId: patch.accountId } : {}),
      amountMinor: signedAmount(direction, magnitude),
      ...(patch.payee !== undefined ? { payee: patch.payee || null } : {}),
      ...(patch.categoryId !== undefined
        ? { categoryId: patch.categoryId || null }
        : {}),
      ...(patch.note !== undefined ? { note: patch.note || null } : {}),
      ...(patch.cleared !== undefined ? { cleared: patch.cleared } : {}),
      ...(patch.tags ? { tags: patch.tags } : {}),
      updatedAt: now,
    })
    .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
    .returning({ id: transactions.id });
    return saved;
  });

  if (!row) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }

  return NextResponse.json({ id: row.id });
}

/**
 * Delete it. A hard delete, unlike habits: a mistyped expense is a mistake to erase rather than history to keep.
 *
 * Deleting one leg of a transfer deletes both. A lone leg is money appearing
 * from nowhere, and the ledger would never balance again.
 */
export async function DELETE(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  /*
   * A path segment is not a UUID until it has been checked. Handing "abc" to a
   * uuid column raises 22P02 and surfaces as a 500 — an unhandled error for
   * what is only a mistyped URL.
   */
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  }


  const [existing] = await db
    .select({
      id: transactions.id,
      transferGroupId: transactions.transferGroupId,
    })
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
    .limit(1);

  if (!existing) {
    // Already gone is the state the caller wanted. A replayed delete from the
    // outbox must not stall the queue behind it on a 404.
    return NextResponse.json({ id, deleted: 0, replayed: true });
  }

  const deleted = await db.transaction(async (tx) => {
    // "Got it" and "Mark invested" created more than this row: take the mark and the contribution back too.
    const marks = await tx.delete(billPayments).where(eq(billPayments.transactionId, id)).returning({ entryId: billPayments.investmentEntryId });
    for (const { entryId } of marks) if (entryId) await tx.delete(investmentEntries).where(eq(investmentEntries.id, entryId));
    await tx.delete(investmentEntries).where(loggedWith(id, user.id));
    return tx
      .delete(transactions)
      .where(
        and(
          eq(transactions.userId, user.id),
          existing.transferGroupId
            ? eq(transactions.transferGroupId, existing.transferGroupId)
            : eq(transactions.id, id),
        ),
      )
      .returning({ id: transactions.id });
  });

  return NextResponse.json({ id, deleted: deleted.length });
}
