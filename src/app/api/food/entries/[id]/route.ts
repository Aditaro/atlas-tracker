import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { foodEntries } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getFoodDay } from "@/lib/queries/nutrition";

/**
 * Remove an entry.
 *
 * A real delete, unlike archiving a food: an entry is a single act of eating,
 * and removing one is undoing a mistake rather than rewriting history. Nothing
 * hangs off it.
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
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }

  const [removed] = await db
    .delete(foodEntries)
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, user.id)))
    .returning({ date: foodEntries.date });

  if (!removed) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }

  return NextResponse.json(await getFoodDay(user.id, removed.date));
}
