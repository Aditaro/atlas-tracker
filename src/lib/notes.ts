import { z } from "zod";
import { parseTags } from "./voice-shared";

/**
 * The plain-text targets in `[[Title]]` and `[[Title|label]]` links.
 *
 * Keep this separate from the database layer: the seed script and any future
 * offline editor need exactly the same parsing rule.
 */
const WIKILINK_RE = /\[\[([^\]|]+?)(?:\|[^\]]+?)?\]\]/g;

export function wikilinkTargets(markdown: string): string[] {
  const targets = new Set<string>();
  for (const match of markdown.matchAll(WIKILINK_RE)) {
    const target = match[1].trim();
    if (target) targets.add(target);
  }
  return [...targets];
}

export const NOTE_BODY_MAX = 100_000;

export const noteInputSchema = z.object({
  title: z.string().trim().min(1, "Give this note a title").max(160),
  bodyMd: z.string().max(NOTE_BODY_MAX),
  kind: z.enum(["note", "journal"]).default("note"),
  date: z.string().date().nullable().optional(),
  pinned: z.boolean().default(false),
  mood: z.number().int().min(1).max(5).nullable().optional(),
  energy: z.number().int().min(1).max(5).nullable().optional(),
  /** Comma-separated in the form; stored as a cleaned list. */
  tags: z.union([z.string().max(600), z.array(z.string())]).transform((v) => (Array.isArray(v) ? parseTags(v.join(",")) : parseTags(v))).optional(),
});

/** Replace each resolved [[Title]] / [[Title|label]] with a markdown link; unresolved ones stay readable text. */
export function linkWikilinks(markdown: string, idByTitle: ReadonlyMap<string, string>): string {
  return markdown.replace(WIKILINK_RE_G, (_all, target: string, label?: string) => {
    const title = target.trim();
    const text = (label ?? title).replace(/[[\]]/g, "");
    const id = idByTitle.get(title);
    return id ? `[${text}](/notes/${id})` : text;
  });
}
const WIKILINK_RE_G = /\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g;

export type NoteInput = z.infer<typeof noteInputSchema>;
