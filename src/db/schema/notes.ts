/**
 * notes.ts — markdown notes + daily journal, Obsidian-style.
 *
 * `[[wikilinks]]` are parsed on save into `note_links`. Unresolved links keep
 * `target_title_raw` so they resolve automatically once that note exists.
 * Backlinks are a reverse query on the same table; the graph view is
 * notes+tags as nodes, note_links+taggings as edges.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

export const noteKindEnum = pgEnum("note_kind", ["note", "journal"]);

export const notes = pgTable(
  "notes",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull().default(""),
    bodyMd: text().notNull().default(""),
    kind: noteKindEnum().notNull().default("note"),
    /** Journal entries are one-per-day; plain notes may still be dated. */
    date: date({ mode: "string" }),
    pinned: boolean().notNull().default(false),
    /** Journal mood and energy, 1 (low) to 5 (high). Both optional. */
    mood: smallint(),
    energy: smallint(),
    /** Free tags; a "/" nests (work/projects), so tags double as folders. */
    tags: text().array().notNull().default([]),
    archived: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),

    // NOTE: `search_vector tsvector GENERATED ALWAYS AS (...) STORED` and its
    // GIN index live in the hand-written migration 0001_calendar_and_search.sql
    // — drizzle-kit cannot express a generated tsvector column. It is
    // deliberately absent from this table definition so drizzle-kit never
    // tries to own (or drop) it. Query it via `notesSearchVector` below.
  },
  (t) => [
    index("notes_user_idx").on(t.userId),
    index("notes_date_idx").on(t.date),
    index("notes_kind_idx").on(t.userId, t.kind),
    index("notes_updated_at_idx").on(t.updatedAt),
    /** One live journal entry per day; a deleted (archived) one frees its day. */
    uniqueIndex("notes_journal_date_uq")
      .on(t.userId, t.date)
      .where(sql`${t.kind} = 'journal' and ${t.archived} = false`),
  ],
);

/**
 * Handle to the generated full-text column defined in SQL, for use in
 * `where(sql`${notesSearchVector} @@ plainto_tsquery('english', ${q})`)`.
 */
export const notesSearchVector = sql`notes.search_vector`;

export const noteLinks = pgTable(
  "note_links",
  {
    id: pk(),
    sourceNoteId: uuid()
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    /** Null while the link is unresolved — see `target_title_raw`. */
    targetNoteId: uuid().references(() => notes.id, { onDelete: "set null" }),
    /** Raw `[[text]]` as written, kept so late-created notes auto-resolve. */
    targetTitleRaw: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("note_links_uq").on(t.sourceNoteId, t.targetTitleRaw),
    index("note_links_source_idx").on(t.sourceNoteId),
    index("note_links_target_idx").on(t.targetNoteId),
    index("note_links_target_title_idx").on(t.targetTitleRaw),
  ],
);
