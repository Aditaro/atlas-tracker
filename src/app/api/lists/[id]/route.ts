import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { files, listItems, lists } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { listPatchSchema } from "@/lib/lists-shared";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "List not found" }, { status: 404 });
  const parsed = listPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Give the list a name" }, { status: 400 });
  const rows = await db.update(lists).set({ name: parsed.data.name, updatedAt: new Date() }).where(and(eq(lists.id, id), eq(lists.userId, user.id))).returning({ id: lists.id });
  return rows.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "List not found" }, { status: 404 });
}

/** Delete a list, everything in it, and the pictures, which are files of their own. */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "List not found" }, { status: 404 });
  const gone = await db.transaction(async (tx) => {
    // Locked, so an item or picture being saved at this moment is either seen here or refused there.
    const [list] = await tx.select({ id: lists.id }).from(lists).where(and(eq(lists.id, id), eq(lists.userId, user.id))).for("update");
    if (!list) return false;
    const items = await tx.select({ fileId: listItems.fileId }).from(listItems).where(eq(listItems.listId, id)).for("update");
    await tx.delete(lists).where(eq(lists.id, id));
    const pictures = items.flatMap((item) => item.fileId ?? []);
    if (pictures.length) await tx.delete(files).where(and(inArray(files.id, pictures), eq(files.userId, user.id)));
    return true;
  });
  return gone ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "List not found" }, { status: 404 });
}
