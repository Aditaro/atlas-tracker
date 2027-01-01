import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mediaItems } from "@/db/schema";
import { AnilistError, readAnilistUser } from "@/lib/anilist";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { anilistImportSchema } from "@/lib/media-shared";

/** `?user=` reads a public list. Nothing is saved until you choose. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const name = new URL(request.url).searchParams.get("user")?.trim().slice(0, 50);
  if (!name) return NextResponse.json({ error: "Type your AniList username" }, { status: 400 });
  try {
    return NextResponse.json({ entries: await readAnilistUser(name) });
  } catch (error) {
    if (error instanceof AnilistError) return NextResponse.json({ error: error.message }, { status: 502 });
    throw error;
  }
}

/** Save the chosen titles. A title you already have is left alone unless `update` is set; your comment is always kept. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = anilistImportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the list", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { entries, update } = parsed.data;
  const values = [...new Map(entries.map((e) => [e.anilistId, e])).values()].map((e) => ({ ...e, id: newId(), userId: user.id }));
  const target = { target: [mediaItems.userId, mediaItems.anilistId], where: sql`${mediaItems.anilistId} is not null` };
  const saved = await db.transaction(async (tx) => {
    let added = 0, updated = 0;
    for (let i = 0; i < values.length; i += 300) {
      const q = tx.insert(mediaItems).values(values.slice(i, i + 300));
      const rows = await (update
        ? q.onConflictDoUpdate({ target: target.target, targetWhere: target.where, set: {
            // Lists brought over before these had their own types came in as manga. A type you chose yourself stays.
            kind: sql`case when ${mediaItems.kind} = 'manga' then excluded.kind else ${mediaItems.kind} end`,
            status: sql`excluded.status`, done: sql`excluded.done`, total: sql`excluded.total`, rating: sql`coalesce(excluded.rating, ${mediaItems.rating})`,
            startedOn: sql`coalesce(excluded.started_on, ${mediaItems.startedOn})`,
            finishedOn: sql`case when coalesce(excluded.finished_on, ${mediaItems.finishedOn}) < coalesce(excluded.started_on, ${mediaItems.startedOn}) then coalesce(excluded.started_on, ${mediaItems.startedOn}) else coalesce(excluded.finished_on, ${mediaItems.finishedOn}) end`,
            comment: sql`coalesce(${mediaItems.comment}, excluded.comment)`, updatedAt: new Date(),
          } })
        : q.onConflictDoNothing(target)
      ).returning({ fresh: sql<boolean>`xmax = 0` });
      added += rows.filter((r) => r.fresh).length;
      updated += rows.filter((r) => !r.fresh).length;
    }
    return { added, updated };
  });
  return NextResponse.json({ ...saved, skipped: values.length - saved.added - saved.updated });
}
