import { z } from "zod";

/** "Gym, idea ,#work" → ["gym","idea","work"]: lowercase, no #, deduped, max 10 tags of 30 chars. */
export function parseTags(raw: string): string[] {
  const tags = raw.split(/[,\n]/).map((t) => t.trim().replace(/^#+/, "").toLowerCase().slice(0, 30)).filter(Boolean);
  return [...new Set(tags)].slice(0, 10);
}

export const voicePatchSchema = z.object({
  title: z.string().trim().max(200).nullable(),
  note: z.string().trim().max(10000).nullable(),
  tags: z.string().max(400).transform(parseTags),
}).partial().refine((v) => Object.keys(v).length > 0);
