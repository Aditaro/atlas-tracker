/** Browser-safe rules for Lists: what counts as a link, and what a form may send. */
import { z } from "zod";

/** The address if it is an ordinary web link, otherwise null. Used when saving and again when showing. */
export function webLink(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  return /^https?:$/.test(url.protocol) && url.href.length <= 2_000 ? url.href : null;
}

export const siteOf = (link: string) => new URL(link).hostname.replace(/^www\./, "");

/** One box takes a link or a name. Shared text such as "Nice watch https://…" is both. */
export function readEntry(text: string): { title: string | null; url: string | null } {
  const found = text.match(/https?:\/\/\S+/i)?.[0] ?? text.match(/^\s*www\.\S+\.\S+\s*$/i)?.[0];
  const url = found ? webLink(/^\s*www\./i.test(found) ? `https://${found.trim()}` : found) : null;
  const title = (url ? text.replace(found!, "") : text).replace(/\s+/g, " ").trim();
  return { title: title || null, url };
}

const name = z.string().trim().min(1, "Give it a name").max(80);
const note = z.string().trim().max(1_000).nullish().transform((v) => v || null);

export const listInputSchema = z.object({ id: z.string().uuid().optional(), name });
export const listPatchSchema = z.object({ name });
export const itemInputSchema = z.object({ id: z.string().uuid().optional(), text: z.string().trim().min(1, "Paste a link or type a name").max(2_200), note });
export const itemPatchSchema = z.object({
  title: z.string().trim().min(1, "Give it a name").max(200),
  url: z.string().trim().nullable().transform((v) => v || null).refine((v) => v === null || webLink(v) !== null, "Use a link that starts with http:// or https://").transform(webLink),
  note,
}).partial().refine((patch) => Object.keys(patch).length > 0, "Nothing to change");

export const howManyItems = (n: number) => `${n} item${n === 1 ? "" : "s"}`;
