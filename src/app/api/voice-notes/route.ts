import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { voiceNotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { storeUpload } from "@/lib/file-store";
import { isUuid, newId } from "@/lib/ids";
import { parseTags } from "@/lib/voice-shared";

/** The client names the recording, so a retry after a lost reply finds the first one instead of storing it twice. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const date = form?.get("date");
  if (!form || typeof date !== "string" || !isValidDateString(date)) return NextResponse.json({ error: "Check the date" }, { status: 400 });
  const dur = Number(form.get("durationSeconds"));
  const title = form.get("title");

  const given = form.get("id");
  const id = isUuid(given) ? given : newId();
  const out = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const [existing] = await tx.select({ userId: voiceNotes.userId }).from(voiceNotes).where(eq(voiceNotes.id, id));
    if (existing) return existing.userId === user.id ? { id, replayed: true } : { error: "Could not save", status: 409 };
    const stored = await storeUpload(tx, user.id, form.get("file"), "audio");
    if ("error" in stored) return stored;
    const [row] = await tx.insert(voiceNotes).values({
      id, userId: user.id, fileId: stored.id, date,
      durationSeconds: Number.isInteger(dur) && dur > 0 && dur <= 7200 ? dur : null,
      title: typeof title === "string" && title.trim() ? title.trim().slice(0, 200) : null,
      tags: parseTags(String(form.get("tags") ?? "")),
    }).returning({ id: voiceNotes.id });
    return { id: row.id };
  });
  if ("error" in out) return NextResponse.json({ error: out.error }, { status: out.status });
  return NextResponse.json(out, { status: "replayed" in out ? 200 : 201 });
}
