import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { listItems, lists } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { sniffFile } from "@/lib/file-sniff";
import { storeBytes, storeUpload } from "@/lib/file-store";
import { isUuid, newId } from "@/lib/ids";
import { linkPreview } from "@/lib/link-preview";
import { itemInputSchema, readEntry, siteOf } from "@/lib/lists-shared";
import { itemOf } from "@/lib/queries/lists";

/**
 * Add a link or a name, with a note and photo if there are any. It is saved before Atlas visits the link, so a slow or
 * broken site can't lose it, and nothing holds the database while waiting. The client names it, so a retry adds one.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id: listId } = await ctx.params;
  if (!isUuid(listId)) return NextResponse.json({ error: "List not found" }, { status: 404 });
  const form = await request.formData().catch(() => null);
  const note = form?.get("note"); // a form sends each line break as two characters
  const parsed = itemInputSchema.safeParse({ id: form?.get("id") ?? undefined, text: form?.get("text"), note: note?.toString().replace(/\r\n/g, "\n") });
  if (!form || !parsed.success) return NextResponse.json({ error: "Paste a link or type a name" }, { status: 400 });
  const { id = newId(), text } = parsed.data, entry = readEntry(text), { url } = entry;
  const title = (entry.title ?? siteOf(url!)).slice(0, 200);

  const out = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const [list] = await tx.update(lists).set({ updatedAt: new Date() }).where(and(eq(lists.id, listId), eq(lists.userId, user.id))).returning({ id: lists.id });
    if (!list) return { error: "List not found", status: 404 };
    const [existing] = await tx.select({ listId: listItems.listId }).from(listItems).where(eq(listItems.id, id));
    if (existing) return existing.listId === listId ? { id, replayed: true } : { error: "Could not save", status: 409 };
    const photo = form.has("file") ? await storeUpload(tx, user.id, form.get("file"), "photo") : null;
    if (photo && "error" in photo) return photo;
    await tx.insert(listItems).values({ id, listId, title, url, note: parsed.data.note, fileId: photo?.id });
    return { id };
  });
  if ("error" in out) return NextResponse.json({ error: out.error }, { status: out.status });
  if ("replayed" in out) return NextResponse.json(out);

  if (url && !(entry.title && form.has("file"))) {
    const found = await linkPreview(url), type = found.picture && sniffFile(found.picture);
    if (found.title || type) await db.transaction(async (tx) => {
      // It may have been deleted or changed while the site was answering. What the person did wins.
      const [item] = await tx.select({ title: listItems.title, fileId: listItems.fileId }).from(listItems).where(itemOf(user.id, listId, id)).for("update");
      if (!item) return;
      await tx.update(listItems).set({
        title: found.title && !entry.title && item.title === title ? found.title : undefined,
        fileId: type && !item.fileId ? await storeBytes(tx, user.id, found.picture!, type) : undefined,
        updatedAt: new Date(),
      }).where(eq(listItems.id, id));
    });
  }
  return NextResponse.json({ id }, { status: 201 });
}
