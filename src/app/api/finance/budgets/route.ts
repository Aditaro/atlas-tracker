import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { budgets, categories } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { startOfMonth } from "@/lib/dates";
import { userToday } from "@/lib/queries/today";

const schema = z.object({
  categoryId: z.string().uuid(),
  amountMinor: z.number().int().positive().max(2_000_000_000),
});

/** Set (or change) the standing monthly budget for one of the user's expense categories. */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the amount" }, { status: 400 });
  const { categoryId, amountMinor } = parsed.data;

  const [cat] = await db.select({ id: categories.id }).from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.userId, user.id), eq(categories.kind, "expense"))).limit(1);
  if (!cat) return NextResponse.json({ error: "Category not found" }, { status: 404 });

  const updated = await db.update(budgets).set({ amountMinor })
    .where(and(eq(budgets.userId, user.id), eq(budgets.categoryId, categoryId), eq(budgets.period, "monthly"), isNull(budgets.endsOn)))
    .returning({ id: budgets.id });
  if (updated.length === 0) {
    await db.insert(budgets).values({ userId: user.id, categoryId, period: "monthly", amountMinor, startsOn: startOfMonth(userToday(user.timezone)) })
      .onConflictDoUpdate({ target: [budgets.categoryId, budgets.period, budgets.startsOn], set: { amountMinor, endsOn: null } });
  }
  return NextResponse.json({ ok: true });
}
