import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, transactions } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { accountInputSchema } from "@/lib/finance/shared";
import { forgetSource } from "@/lib/queries/forget-source";

/** Edit an account. */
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
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const parsed = accountInputSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;

  const [row] = await db
    .update(accounts)
    .set({
      name: input.name,
      type: input.type,
      openingBalanceMinor: input.openingBalanceMinor,
      color: input.color || null,
      ...(input.keepMinimumMinor !== undefined ? { keepMinimumMinor: input.keepMinimumMinor } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
    .returning({ id: accounts.id });

  if (!row) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  return NextResponse.json({ id: row.id });
}

/**
 * Close or reopen an account by default. With ?forever=1 it is deleted, but
 * only when it has no transactions: their history is never erased by accident.
 * Bills on the account cascade with it.
 */
export async function DELETE(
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
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const params = new URL(request.url).searchParams;
  if (params.get("forever") === "1") {
    // Lock the account row so no transaction can be added between the check and the delete.
    const outcome = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
        .for("update");
      if (!locked) return "missing" as const;
      const [entry] = await tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(eq(transactions.accountId, id))
        .limit(1);
      if (entry) return "has_entries" as const;
      await tx.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, user.id)));
      await forgetSource(tx, "account", id);
      return "deleted" as const;
    });
    if (outcome === "missing") {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    if (outcome === "has_entries") {
      return NextResponse.json(
        { error: "This account has entries. Close it to keep them, or delete its entries first." },
        { status: 409 },
      );
    }
    return NextResponse.json({ id, deleted: true });
  }

  const restore = params.get("restore") === "1";

  const [row] = await db
    .update(accounts)
    .set({ archived: !restore, updatedAt: new Date() })
    .where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
    .returning({ id: accounts.id, archived: accounts.archived });

  if (!row) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  return NextResponse.json(row);
}
