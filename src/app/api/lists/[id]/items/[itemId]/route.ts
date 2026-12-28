import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { files, listItems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { itemPatchSchema } from "@/lib/lists-shared";
import { itemOf } from "@/lib/queries/lists";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, itemId } = await ctx.params;
  if (!isUuid(id) || !isUuid(itemId)) return NextResponse.json({ error: "Item not found" }, { status: 404 });
  const parsed = itemPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the name and the link" }, { status: 400 });
  const rows = await db.update(listItems).set({ ...parsed.data, updatedAt: new Date() }).where(itemOf(user.id, id, itemId)).returning({ id: listItems.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Item not found" }, { status: 404 });
}

/** Delete it, and its picture, which is a file of its own. */
export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id, itemId } = await ctx.params;
  if (!isUuid(id) || !isUuid(itemId)) return NextResponse.json({ error: "Item not found" }, { status: 404 });
  const gone = await db.transaction(async (tx) => {
    const [item] = await tx.delete(listItems).where(itemOf(user.id, id, itemId)).returning({ fileId: listItems.fileId });
    if (item?.fileId) await tx.delete(files).where(and(eq(files.id, item.fileId), eq(files.userId, user.id)));
    return Boolean(item);
  });
  return gone ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Item not found" }, { status: 404 });
}
