import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { signedAmount, transactionInputSchema } from "@/lib/finance/shared";
import { newId } from "@/lib/ids";
import { ownedAccountIds, ownsCategory } from "@/lib/queries/finance";

/**
 * Record money moving.
 *
 * The client supplies the id, so a retried or replayed request lands on the
 * same row instead of recording the same expense twice — the contract every
 * other write in Atlas uses, and what makes the offline outbox safe.
 *
 * A transfer writes TWO rows sharing a `transfer_group_id`: −x on the account
 * it left, +x on the one it reached. That is what lets a transfer move both
 * balances while counting as neither income nor spend.
 */
/** Thrown inside the insert transaction to roll it back. */
class PartlyUsedIds extends Error {}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const parsed = transactionInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;

  if (input.kind === "transfer") {
    if (input.fromAccountId === input.toAccountId) {
      return NextResponse.json(
        { error: "A transfer needs two different accounts" },
        { status: 400 },
      );
    }

    // Both accounts checked in one query, and against THIS user — a path or
    // body id is never proof of ownership.
    const owned = await ownedAccountIds(user.id, [
      input.fromAccountId,
      input.toAccountId,
    ]);
    if (owned.size !== 2) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const fromId = input.id ?? newId();
    const toId = input.toId ?? newId();
    if (fromId === toId) {
      return NextResponse.json(
        { error: "The two legs need different ids" },
        { status: 400 },
      );
    }
    const transferGroupId = newId();

    /*
     * One transaction, so a transfer can never exist as a single leg. Half a
     * transfer is worse than none: the balances are wrong and nothing on the
     * screen says why.
     */
    let written: { id: string }[];
    try {
      written = await db.transaction(async (tx) => {
        const rows: { id: string }[] = await tx
          .insert(transactions)
          .values([
            {
              id: fromId,
              userId: user.id,
              accountId: input.fromAccountId,
              date: input.date,
              amountMinor: -input.amountMinor,
              payee: null,
              note: input.note || null,
              transferGroupId,
            },
            {
              id: toId,
              userId: user.id,
              accountId: input.toAccountId,
              date: input.date,
              amountMinor: input.amountMinor,
              payee: null,
              note: input.note || null,
              transferGroupId,
            },
          ])
          .onConflictDoNothing()
          .returning({ id: transactions.id });

        /*
         * One leg existed and one did not, which no legitimate flow produces —
         * a client reusing one id and generating the other. Rolling back INSIDE
         * the transaction is what makes this safe: a compensating delete issued
         * afterwards on another connection leaves a lone leg behind if the
         * process dies in between, and a lone leg is money appearing from
         * nowhere that nothing on any screen explains.
         */
        if (rows.length === 1) throw new PartlyUsedIds();
        return rows;
      });
    } catch (error) {
      if (error instanceof PartlyUsedIds) {
        return NextResponse.json(
          { error: "Those ids are already partly used" },
          { status: 409 },
        );
      }
      throw error;
    }

    if (written.length === 0) {
      // Both ids already there — a replay. Report the state it wanted.
      return NextResponse.json({ id: fromId, toId, replayed: true });
    }

    return NextResponse.json(
      { id: fromId, toId, transferGroupId },
      { status: 201 },
    );
  }

  const owned = await ownedAccountIds(user.id, [input.accountId]);
  if (owned.size !== 1) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  if (input.categoryId && !(await ownsCategory(user.id, input.categoryId))) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  const id = input.id ?? newId();

  const [row] = await db
    .insert(transactions)
    .values({
      id,
      userId: user.id,
      accountId: input.accountId,
      date: input.date,
      amountMinor: signedAmount(input.kind, input.amountMinor),
      payee: input.payee || null,
      categoryId: input.categoryId || null,
      note: input.note || null,
      tags: input.tags ?? [],
    })
    .onConflictDoNothing()
    .returning({ id: transactions.id });

  // Nothing returned means the id already existed — a replay. The intended
  // state is the state, so report success rather than a conflict the outbox
  // would read as permanent failure.
  if (!row) {
    const [existing] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json({ error: "Could not record it" }, { status: 409 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}

/** How many transactions a user has — used by the empty state. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(transactions)
    .where(eq(transactions.userId, user.id));
  return NextResponse.json({ count });
}
