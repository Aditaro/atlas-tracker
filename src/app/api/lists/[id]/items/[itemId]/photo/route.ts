import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { files, listItems } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { storeUpload } from "@/lib/file-store";
import { isUuid } from "@/lib/ids";
import { itemOf } from "@/lib/queries/lists";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

/** Swap the picture for `upload`, or for none, and delete the old one. */
async function change(userId: string, { id, itemId }: { id: string; itemId: string }, upload?: FormDataEntryValue | null) {
  if (!isUuid(id) || !isUuid(itemId)) return NextResponse.json({ error: "Item not found" }, { status: 404 });
  const out = await db.transaction(async (tx) => {
    const [item] = await tx.select({ fileId: listItems.fileId }).from(listItems).where(itemOf(userId, id, itemId)).for("update");
    if (!item) return { error: "Item not found", status: 404 };
    const stored = upload === undefined ? { id: null } : await storeUpload(tx, userId, upload, "photo");
    if ("error" in stored) return stored;
    await tx.update(listItems).set({ fileId: stored.id, updatedAt: new Date() }).where(eq(listItems.id, itemId));
    if (item.fileId) await tx.delete(files).where(and(eq(files.id, item.fileId), eq(files.userId, userId)));
    return { ok: true };
  });
  return "error" in out ? NextResponse.json({ error: out.error }, { status: out.status }) : NextResponse.json(out);
}

export async function POST(request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  return change(user.id, await ctx.params, form?.get("file") ?? null);
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return change(user.id, await ctx.params);
}
