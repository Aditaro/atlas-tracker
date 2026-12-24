import { NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { budgets, categories } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { startOfMonth } from "@/lib/dates";
import { userToday } from "@/lib/queries/today";

const schema = z.object({
  categoryId: z.string().uuid().optional(),
  /** "Protein": uses the category with that name, or starts one. */
  name: z.string().trim().min(1).max(60).optional(),
  amountMinor: z.number().int().positive().max(2_000_000_000),
}).refine((v) => Boolean(v.categoryId) !== Boolean(v.name));

/** Set (or change) the standing monthly budget for one of the user's expense categories. */
export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the amount" }, { status: 400 });
  const { name, amountMinor } = parsed.data;

  const find = () => db.select({ id: categories.id, archived: categories.archived }).from(categories)
    .where(and(eq(categories.userId, user.id), eq(categories.kind, "expense"), name ? sql`lower(${categories.name}) = lower(${name})` : eq(categories.id, parsed.data.categoryId!))).orderBy(categories.archived).limit(1);
  let [cat] = await find();
  if (!cat && name) {
    await db.insert(categories).values({ userId: user.id, name, kind: "expense" }).onConflictDoNothing();
    [cat] = await find();
  }
  if (!cat) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  const categoryId = cat.id;
  if (cat.archived) await db.update(categories).set({ archived: false }).where(and(eq(categories.id, categoryId), eq(categories.userId, user.id)));

  const updated = await db.update(budgets).set({ amountMinor })
    .where(and(eq(budgets.userId, user.id), eq(budgets.categoryId, categoryId), eq(budgets.period, "monthly"), isNull(budgets.endsOn)))
    .returning({ id: budgets.id });
  if (updated.length === 0) {
    await db.insert(budgets).values({ userId: user.id, categoryId, period: "monthly", amountMinor, startsOn: startOfMonth(userToday(user.timezone)) })
      .onConflictDoUpdate({ target: [budgets.categoryId, budgets.period, budgets.startsOn], set: { amountMinor, endsOn: null } });
  }
  return NextResponse.json({ ok: true });
}
