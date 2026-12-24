import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { accountInputSchema } from "@/lib/finance/shared";
import { isUuid, newId } from "@/lib/ids";

/**
 * Add an account.
 *
 * The opening balance is the position on the day you started tracking, not
 * zero — without it every balance is wrong by a constant and the app is
 * useless for the one question it exists to answer.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = accountInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = isUuid(body?.id) ? body.id : newId();

  const [{ nextSort }] = await db
    .select({ nextSort: sql<number>`coalesce(max(${accounts.sort}), -1) + 1` })
    .from(accounts)
    .where(eq(accounts.userId, user.id));

  const [row] = await db
    .insert(accounts)
    .values({
      id,
      userId: user.id,
      name: input.name,
      type: input.type,
      // Accounts inherit the user's currency; a per-account override is a
      // multi-currency feature, and half of one is worse than none.
      currency: user.currency,
      openingBalanceMinor: input.openingBalanceMinor,
      color: input.color || null,
      keepMinimumMinor: input.keepMinimumMinor ?? null,
      sort: nextSort,
    })
    .onConflictDoNothing()
    .returning({ id: accounts.id });

  if (!row) {
    const [existing] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json({ error: "Could not create" }, { status: 409 });
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}
