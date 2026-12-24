import "server-only";

import { z } from "zod";
import { isValidDateString } from "@/lib/dates";
import type { AnilistEntry, AnilistHit } from "@/lib/media-shared";

/**
 * The only outside service Atlas talks to, and only when you search or import. It is sent the
 * words you type, the username you give, or title ids; never anything else from Atlas.
 */
const API = process.env.ANILIST_URL ?? "https://graphql.anilist.co";
const COVER_HOSTS = new Set(["s4.anilist.co", ...(process.env.ANILIST_URL ? [new URL(process.env.ANILIST_URL).host] : [])]);

export class AnilistError extends Error {}

const title = z.object({ romaji: z.string().nullish(), english: z.string().nullish() });
const media = z.object({
  id: z.number().int(), type: z.enum(["ANIME", "MANGA"]), format: z.string().nullish(), title,
  episodes: z.number().int().nullish(), chapters: z.number().int().nullish(),
  startDate: z.object({ year: z.number().int().nullish() }).nullish(), coverImage: z.object({ medium: z.string().nullish() }).nullish(),
});
const MEDIA = "id type format title{romaji english} episodes chapters startDate{year} coverImage{medium}";

async function ask<T>(query: string, variables: object, shape: z.ZodType<T>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(12_000), cache: "no-store" });
  } catch {
    throw new AnilistError("Couldn't reach AniList. Check your internet connection.");
  }
  if (res.status === 404) throw new AnilistError("AniList has no public list under that name.");
  if (res.status === 429) throw new AnilistError("AniList is busy. Wait a minute and try again.");
  const parsed = z.object({ data: shape }).safeParse(await res.json().catch(() => null));
  if (!res.ok || !parsed.success) throw new AnilistError("AniList sent back something unexpected. Try again later.");
  return parsed.data.data;
}

const nameOf = (t: z.infer<typeof title>) => (t.english || t.romaji || "Untitled").slice(0, 200);
const totalOf = (m: z.infer<typeof media>) => (m.type === "ANIME" ? m.episodes : m.chapters) || null;
const kindOf = (m: z.infer<typeof media>) => (m.type === "ANIME" ? "anime" as const : "manga" as const);

async function coverBytes(url: string | null | undefined): Promise<Buffer | null> {
  if (!url || !URL.canParse(url) || !COVER_HOSTS.has(new URL(url).host)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "error" });
    const bytes = Buffer.from(await res.arrayBuffer());
    return res.ok && bytes.length < 500_000 ? bytes : null;
  } catch {
    return null; // a missing picture is never worth failing for
  }
}

export async function searchAnilist(words: string): Promise<AnilistHit[]> {
  const data = await ask(`query($s:String){Page(perPage:12){media(search:$s,sort:SEARCH_MATCH,isAdult:false){${MEDIA}}}}`, { s: words }, z.object({ Page: z.object({ media: z.array(media) }) }));
  // Pictures travel inside the reply: the page itself is never allowed to contact another site.
  return Promise.all(data.Page.media.map(async (m) => {
    const cover = await coverBytes(m.coverImage?.medium);
    return { anilistId: m.id, kind: kindOf(m), title: nameOf(m.title), format: m.format ?? null, year: m.startDate?.year ?? null, total: totalOf(m), cover: cover ? `data:image/jpeg;base64,${cover.toString("base64")}` : null };
  }));
}

const STATUS = { CURRENT: "in_progress", REPEATING: "in_progress", PLANNING: "planned", COMPLETED: "completed", DROPPED: "dropped", PAUSED: "paused" } as const;
const fuzzy = z.object({ year: z.number().nullish(), month: z.number().nullish(), day: z.number().nullish() }).nullish();
const dayOf = (d: z.infer<typeof fuzzy>) => {
  const s = d?.year && d.month && d.day ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` : "";
  return isValidDateString(s) ? s : null;
};

/** Everything on someone's public lists, ready to choose from. */
export async function readAnilistUser(user: string): Promise<AnilistEntry[]> {
  const entry = z.object({ status: z.enum(["CURRENT", "REPEATING", "PLANNING", "COMPLETED", "DROPPED", "PAUSED"]).nullable(), score: z.number().nullish(), progress: z.number().int().nullish(), startedAt: fuzzy, completedAt: fuzzy, notes: z.string().nullish(), media });
  const shape = z.object({ MediaListCollection: z.object({ lists: z.array(z.object({ entries: z.array(entry) }).nullable()).nullable() }).nullable() });
  const read = (type: string) => ask(`query($u:String,$t:MediaType){MediaListCollection(userName:$u,type:$t){lists{entries{status score(format:POINT_10) progress startedAt{year month day} completedAt{year month day} notes media{${MEDIA}}}}}}`, { u: user, t: type }, shape);
  const both = await Promise.all([read("ANIME"), read("MANGA")]);
  const out = new Map<number, AnilistEntry>(); // custom lists repeat the same title
  for (const e of both.flatMap((b) => b.MediaListCollection?.lists ?? []).flatMap((l) => l?.entries ?? [])) {
    const started = dayOf(e.startedAt), finished = dayOf(e.completedAt);
    out.set(e.media.id, {
      anilistId: e.media.id, kind: kindOf(e.media), title: nameOf(e.media.title), total: totalOf(e.media), done: Math.max(0, e.progress ?? 0),
      status: e.status ? STATUS[e.status] : "planned", rating: e.score && e.score >= 1 ? Math.min(10, Math.round(e.score)) : null,
      startedOn: started, finishedOn: finished && started && finished < started ? null : finished, comment: e.notes?.trim().slice(0, 4000) || null,
    });
  }
  return [...out.values()];
}

/** Cover pictures for up to 25 titles, by id. */
export async function anilistCovers(ids: number[]): Promise<Map<number, Buffer>> {
  const data = await ask(`query($i:[Int]){Page(perPage:25){media(id_in:$i){${MEDIA}}}}`, { i: ids.slice(0, 25) }, z.object({ Page: z.object({ media: z.array(media) }) }));
  const pairs = await Promise.all(data.Page.media.map(async (m) => [m.id, await coverBytes(m.coverImage?.medium)] as const));
  return new Map(pairs.filter((p): p is [number, Buffer] => p[1] !== null));
}
