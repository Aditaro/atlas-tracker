import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { wishes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { wishPatchSchema } from "@/lib/finance/wishes";
import { isUuid } from "@/lib/ids";
import { ownsCategory } from "@/lib/queries/finance";
import { ownedWish } from "@/lib/queries/wishes";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = wishPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the form" }, { status: 400 });
  const { first, wasMinor, ...changes } = parsed.data;
  if (changes.categoryId && !(await ownsCategory(user.id, changes.categoryId))) return NextResponse.json({ error: "Category not found" }, { status: 404 });
  const rows = await db.update(wishes)
    .set({ ...changes, ...(first ? { sort: sql`(select min(sort) - 1 from wishes where user_id = ${user.id})` } : {}) })
    .where(and(eq(wishes.id, id), eq(wishes.userId, user.id), wasMinor === undefined ? undefined : eq(wishes.savedMinor, wasMinor))).returning({ id: wishes.id });
  if (rows.length) return NextResponse.json({ ok: true });
  return wasMinor !== undefined && (await ownedWish(user.id, id))
    ? NextResponse.json({ error: "The amount kept has changed since you opened this. Open the page again, then try once more." }, { status: 409 })
    : NextResponse.json({ error: "Not found" }, { status: 404 });
}

/** Takes it off the list. If it was bought, the purchase stays in Money. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const rows = await db.delete(wishes).where(and(eq(wishes.id, id), eq(wishes.userId, user.id))).returning({ id: wishes.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
