import { z } from "zod";

/** How many tags one thing can have. */
export const MAX_TAGS = 10;

/** "Gym, idea ,#work" → ["gym","idea","work"]: lowercase, no #, deduped, max 10 tags of 30 chars. */
export function parseTags(raw: string): string[] {
  const tags = raw.split(/[,\n]/).map((t) => t.trim().replace(/^#+/, "").toLowerCase().slice(0, 30)).filter(Boolean);
  return [...new Set(tags)].slice(0, MAX_TAGS);
}
/** Tags as typed in a form. */
export const tagsField = z.string().max(400).transform(parseTags);

export const voicePatchSchema = z.object({
  title: z.string().trim().max(200).nullable(),
  note: z.string().trim().max(10000).nullable(),
  tags: tagsField,
}).partial().refine((v) => Object.keys(v).length > 0);
