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

/** What a note says, a paragraph or a list item at a time, without its markdown or its code. Headings are left out unless there is nothing else. */
export function plainLines(markdown: string): string[] {
  const said: string[] = [], headings: string[] = [];
  let code = false, joins = false; // a paragraph goes on until an empty line
  for (const raw of markdown.split("\n")) {
    const line = raw.trim().replace(/^(?:>\s*)+/, "");
    if (/^(?:```|~~~)/.test(line)) { code = !code; joins = false; continue; }
    if (code || /^[-*_|:\s]*$/.test(line)) { joins = false; continue; }
    if (/^#{1,6}\s/.test(line)) { headings.push(line.replace(/^#+\s+|\s+#+$/g, "")); joins = false; continue; }
    if (line.startsWith("|")) { said.push(line.split("|").map((cell) => cell.trim()).filter(Boolean).join(", ")); joins = false; continue; }
    const item = line.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, "");
    if (joins && item === line) said[said.length - 1] += ` ${line}`; else said.push(item);
    joins = true;
  }
  return (said.length ? said : headings).map(plain).filter(Boolean);
}
const plain = (text: string) => text
  .replace(WIKILINK_RE_G, (_all, target: string, label?: string) => (label ?? target).trim())
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/(\*\*|__|~~)(.+?)\1/g, "$2")
  .replace(/(?<![\w*])\*([^*]+)\*(?![\w*])|(?<!\w)_([^_]+)_(?!\w)/g, (_all, star?: string, line?: string) => star ?? line ?? "")
  .replace(/`+/g, "").trim();

export type NoteInput = z.infer<typeof noteInputSchema>;
