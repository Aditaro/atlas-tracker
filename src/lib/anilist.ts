import "server-only";

import { z } from "zod";
import { isValidDateString } from "@/lib/dates";
import type { AnilistEntry } from "@/lib/media-shared";

/**
 * An outside service, asked only when you import. It is sent the username you give, never anything else from Atlas.
 */
const API = process.env.ANILIST_URL;

/** Off unless ANILIST_URL is set: AniList's terms limit use in anime list apps, so whoever runs a copy decides. */
export const anilistOn = () => Boolean(API);

export class AnilistError extends Error {}

const title = z.object({ romaji: z.string().nullish(), english: z.string().nullish() });
const media = z.object({
  id: z.number().int(), type: z.enum(["ANIME", "MANGA"]), format: z.string().nullish(), title,
  episodes: z.number().int().nullish(), chapters: z.number().int().nullish(),
  countryOfOrigin: z.string().nullish(),
});
const MEDIA = "id type format title{romaji english} episodes chapters countryOfOrigin";

async function ask<T>(query: string, variables: object, shape: z.ZodType<T>): Promise<T> {
  if (!API) throw new AnilistError("AniList is switched off in this copy of Atlas.");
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
const COMIC: Record<string, AnilistEntry["kind"]> = { KR: "manhwa", CN: "manhua", TW: "manhua", HK: "manhua" };
/** AniList files every comic and novel under manga. Its format and country say which it is. Korean and Chinese novels run on the web. */
const kindOf = (m: z.infer<typeof media>) => (m.type === "ANIME" ? "anime" : m.format === "NOVEL" ? (COMIC[m.countryOfOrigin ?? ""] ? "web_novel" : "light_novel") : COMIC[m.countryOfOrigin ?? ""] ?? "manga");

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
