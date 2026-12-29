import { and, eq, not, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { dailyPhotos, files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { storeUpload } from "@/lib/file-store";
import { isUuid, newId } from "@/lib/ids";
import { EVERYDAY, sameSet } from "@/lib/photo-sets";

const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/**
 * Add a photo to a set, or a candid one. A set has one a day, so another replaces it, old file and all.
 * The client names the photo: sending it again, even with its details changed, replaces the first and never makes a second.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const date = form?.get("date");
  if (!form || typeof date !== "string" || !isValidDateString(date)) return NextResponse.json({ error: "Check the date" }, { status: 400 });
  const candid = form.get("candid") === "true";
  const typed = candid ? null : text(form.get("series"), 60);
  const given = form.get("id");
  const id = isUuid(given) ? given : newId();

  const out = await db.transaction(async (tx) => {
    // Two uploads at once (double tap, two tabs) queue here instead of colliding on the unique index.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`photo:${user.id}`}))`);
    const [taken] = await tx.select({ userId: dailyPhotos.userId }).from(dailyPhotos).where(eq(dailyPhotos.id, id));
    if (taken && taken.userId !== user.id) return { error: "Could not save", status: 409 };
    const stored = await storeUpload(tx, user.id, form.get("file"), "photo");
    if ("error" in stored) return stored;
    // A set keeps the spelling it started with.
    const sets = candid ? [] : await tx.selectDistinct({ series: dailyPhotos.series }).from(dailyPhotos).where(and(eq(dailyPhotos.userId, user.id), not(dailyPhotos.candid)));
    const series = (sets.find((s) => sameSet(s.series, typed)) ?? { series: typed }).series;
    const sameDay = candid ? undefined : and(not(dailyPhotos.candid), eq(dailyPhotos.date, date), sql`lower(coalesce(${dailyPhotos.series}, ${EVERYDAY})) = lower(${series ?? EVERYDAY})`);
    const old = await tx.select({ fileId: dailyPhotos.fileId }).from(dailyPhotos).where(and(eq(dailyPhotos.userId, user.id), or(eq(dailyPhotos.id, id), sameDay)));
    for (const { fileId } of old) await tx.delete(files).where(eq(files.id, fileId)); // cascades the old row and blob
    await tx.insert(dailyPhotos).values({ id, userId: user.id, fileId: stored.id, date, series, candid, caption: text(form.get("caption"), 500) });
    return { id, fileId: stored.id };
  });
  if ("error" in out) return NextResponse.json({ error: out.error }, { status: out.status });
  return NextResponse.json(out, { status: 201 });
}
