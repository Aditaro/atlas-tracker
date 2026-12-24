import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { dailyPhotos, files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { storeUpload } from "@/lib/file-store";

const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Set the photo for a day. One per day: uploading again replaces it (old file removed in the same transaction). */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const date = form?.get("date");
  if (!form || typeof date !== "string" || !isValidDateString(date)) return NextResponse.json({ error: "Check the date" }, { status: 400 });

  const out = await db.transaction(async (tx) => {
    // Two uploads for the same day (double tap, two tabs) queue here instead of colliding on the unique index.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`photo:${user.id}:${date}`}))`);
    const stored = await storeUpload(tx, user.id, form.get("file"), "photo");
    if ("error" in stored) return stored;
    const [old] = await tx.select({ fileId: dailyPhotos.fileId }).from(dailyPhotos).where(and(eq(dailyPhotos.userId, user.id), eq(dailyPhotos.date, date)));
    if (old) await tx.delete(files).where(eq(files.id, old.fileId)); // cascades the old row and blob
    const [photo] = await tx.insert(dailyPhotos).values({ userId: user.id, fileId: stored.id, date, series: text(form.get("series"), 60), caption: text(form.get("caption"), 500) }).returning({ id: dailyPhotos.id });
    return { id: photo.id, fileId: stored.id };
  });
  if ("error" in out) return NextResponse.json({ error: out.error }, { status: out.status });
  return NextResponse.json(out, { status: 201 });
}
