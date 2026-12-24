import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { foods } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { foodInputSchema } from "@/lib/nutrition/shared";

/** Edit a food. Correcting it fixes every day it ever appeared in. */
export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Food not found" }, { status: 404 });
  }
  const parsed = foodInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the form", detail: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const input = parsed.data;

  // Scoped by user id as well as row id — never trust the path alone.
  const [row] = await db
    .update(foods)
    .set({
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
      updatedAt: new Date(),
    })
    .where(and(eq(foods.id, id), eq(foods.userId, user.id)))
    .returning({ id: foods.id });

  if (!row) {
    return NextResponse.json({ error: "Food not found" }, { status: 404 });
  }
  return NextResponse.json({ id: row.id });
}

/**
 * Archive or restore by default. With ?forever=1 it is deleted for good, and
 * the logged entries that point at it cascade away with it.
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
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Food not found" }, { status: 404 });
  }
  const params = new URL(request.url).searchParams;
  if (params.get("forever") === "1") {
    const [gone] = await db
      .delete(foods)
      .where(and(eq(foods.id, id), eq(foods.userId, user.id)))
      .returning({ id: foods.id });
    if (!gone) {
      return NextResponse.json({ error: "Food not found" }, { status: 404 });
    }
    return NextResponse.json({ id: gone.id, deleted: true });
  }
  const restore = params.get("restore") === "1";

  const [row] = await db
    .update(foods)
    .set({ archived: !restore, updatedAt: new Date() })
    .where(and(eq(foods.id, id), eq(foods.userId, user.id)))
    .returning({ id: foods.id, archived: foods.archived });

  if (!row) {
    return NextResponse.json({ error: "Food not found" }, { status: 404 });
  }
  return NextResponse.json(row);
}
