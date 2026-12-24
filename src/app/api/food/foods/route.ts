import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { foods } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { foodInputSchema } from "@/lib/nutrition/shared";
import { isUuid, newId } from "@/lib/ids";

/**
 * Add a food to your list.
 *
 * Client-supplied id, so a retry or a replayed queued write lands on the same
 * row instead of creating a second copy — the contract from
 * src/app/api/habits/route.ts.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = foodInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const id = isUuid(body?.id) ? body.id : newId();

  const [{ nextSort }] = await db
    .select({ nextSort: sql<number>`coalesce(max(${foods.sort}), -1) + 1` })
    .from(foods)
    .where(eq(foods.userId, user.id));

  const [row] = await db
    .insert(foods)
    .values({
      id,
      userId: user.id,
      name: input.name,
      brand: input.brand || null,
      servingSize: input.servingSize,
      servingUnit: input.servingUnit,
      kcal: input.kcal,
      proteinG: input.proteinG ?? null,
      carbsG: input.carbsG ?? null,
      fatG: input.fatG ?? null,
      fibreG: input.fibreG ?? null,
      sugarG: input.sugarG ?? null,
      notes: input.notes || null,
      sort: nextSort,
    })
    .onConflictDoNothing()
    .returning({ id: foods.id });

  // Nothing back means the id already existed — a replay. The intended state
  // is the state, so report success.
  if (!row) {
    const [existing] = await db
      .select({ id: foods.id })
      .from(foods)
      .where(and(eq(foods.id, id), eq(foods.userId, user.id)))
      .limit(1);
    if (existing) return NextResponse.json({ id: existing.id, replayed: true });
    return NextResponse.json(
      { error: "You already have a food with that name and brand." },
      { status: 409 },
    );
  }

  return NextResponse.json({ id: row.id }, { status: 201 });
}
