import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { noteLinks, notes, notesSearchVector } from "@/db/schema";

export type NoteListItem = {
  id: string;
  title: string;
  kind: "note" | "journal";
  date: string | null;
  pinned: boolean;
  updatedAt: Date;
  linkCount: number;
  tags: string[];
  mood: number | null;
  /** The start of what's written, still in markdown. */
  start: string;
};

/** How many there are, the newest title, and the days with a journal entry: all without loading the notes. */
export async function getNotesSummary(userId: string): Promise<{ count: number; latest: string | null; journalDates: string[] }> {
  const live = and(eq(notes.userId, userId), eq(notes.archived, false));
  const [[total], [latest], days] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(notes).where(live),
    db.select({ title: notes.title }).from(notes).where(live).orderBy(desc(notes.updatedAt)).limit(1),
    db.select({ date: notes.date }).from(notes).where(and(live, eq(notes.kind, "journal"))),
  ]);
  return { count: total.n, latest: latest?.title ?? null, journalDates: days.flatMap((d) => (d.date ? [d.date] : [])) };
}

export async function getNotes(userId: string, query = "", tag = "", limit = 60): Promise<NoteListItem[]> {
  const term = query.trim();
  // A tag matches itself and anything nested under it: "work" finds "work/projects".
  const tagFilter = tag
    ? sql`exists (select 1 from unnest(${notes.tags}) t where t = ${tag} or t like ${tag.replace(/[\\%_]/g, "\\$&") + "/%"})`
    : undefined;
  const where = term
    ? and(
        eq(notes.userId, userId),
        eq(notes.archived, false),
        tagFilter,
        sql`${notesSearchVector} @@ plainto_tsquery('english', ${term})`,
      )
    : and(eq(notes.userId, userId), eq(notes.archived, false), tagFilter);

  const rows = await db
    .select({
      id: notes.id,
      title: notes.title,
      kind: notes.kind,
      date: notes.date,
      pinned: notes.pinned,
      updatedAt: notes.updatedAt,
      tags: notes.tags,
      mood: notes.mood,
      start: sql<string>`left(${notes.bodyMd}, 600)`,
    })
    .from(notes)
    .where(where)
    .orderBy(desc(notes.pinned), desc(notes.updatedAt))
    .limit(limit);

  if (rows.length === 0) return [];
  const counts = await db
    .select({ sourceNoteId: noteLinks.sourceNoteId, count: sql<number>`count(*)::int` })
    .from(noteLinks)
    .where(inArray(noteLinks.sourceNoteId, rows.map((row) => row.id)))
    .groupBy(noteLinks.sourceNoteId);
  const countByNote = new Map(counts.map((row) => [row.sourceNoteId, row.count]));

  return rows.map((row) => ({ ...row, linkCount: countByNote.get(row.id) ?? 0 }));
}

/** A daily reflection is one durable journal note, never a duplicate form. */
export async function getJournalNoteId(userId: string, date: string): Promise<string | null> {
  const [row] = await db.select({ id: notes.id }).from(notes)
    .where(and(eq(notes.userId, userId), eq(notes.kind, "journal"), eq(notes.archived, false), eq(notes.date, date)))
    .limit(1);
  return row?.id ?? null;
}

export async function getJournalCount(userId: string, from: string, to: string): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(notes)
    .where(and(eq(notes.userId, userId), eq(notes.kind, "journal"), eq(notes.archived, false), gte(notes.date, from), lte(notes.date, to)));
  return row?.count ?? 0;
}

/** Every tag in use, with how many notes carry it. */
export async function getNoteTags(userId: string): Promise<{ tag: string; count: number }[]> {
  const rows = await db.execute<{ tag: string; count: number }>(sql`select t as tag, count(*)::int as count from notes, unnest(tags) t where user_id = ${userId} and archived = false group by t order by t`);
  return [...rows];
}

export type NoteDetail = {
  id: string;
  title: string;
  bodyMd: string;
  kind: "note" | "journal";
  date: string | null;
  pinned: boolean;
  mood: number | null;
  energy: number | null;
  tags: string[];
  updatedAt: Date;
  links: { title: string; targetId: string | null }[];
  backlinks: { id: string; title: string }[];
};

export async function getNote(userId: string, id: string): Promise<NoteDetail | null> {
  const [note] = await db.select().from(notes).where(and(eq(notes.id, id), eq(notes.userId, userId))).limit(1);
  if (!note) return null;

  const [links, backlinks] = await Promise.all([
    db.select({ title: noteLinks.targetTitleRaw, targetId: noteLinks.targetNoteId })
      .from(noteLinks).where(eq(noteLinks.sourceNoteId, id)),
    db.select({ id: notes.id, title: notes.title })
      .from(noteLinks)
      .innerJoin(notes, eq(notes.id, noteLinks.sourceNoteId))
      .where(and(eq(noteLinks.targetNoteId, id), eq(notes.userId, userId)))
      .orderBy(desc(notes.updatedAt)),
  ]);

  return { ...note, links, backlinks };
}

/** Links out of live notes, and every live note's title. A link can still point at an archived note, which has no title here. */
export async function getNoteGraph(userId: string) {
  const live = and(eq(notes.userId, userId), eq(notes.archived, false));
  const [edges, titles] = await Promise.all([
    db.select({ from: noteLinks.sourceNoteId, to: noteLinks.targetNoteId }).from(noteLinks)
      .innerJoin(notes, eq(notes.id, noteLinks.sourceNoteId)).where(and(live, isNotNull(noteLinks.targetNoteId))),
    db.select({ id: notes.id, title: notes.title }).from(notes).where(live),
  ]);
  return { edges, titles: new Map(titles.map((n) => [n.id, n.title])) };
}
