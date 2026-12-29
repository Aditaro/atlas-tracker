import { sql } from "drizzle-orm";
import { boolean, customType, date, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { ideas } from "./mind-extras";
import { notes } from "./notes";
import { createdAt, pk, users } from "./shared";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Metadata only; the bytes live in file_blobs so list queries never carry them. */
export const files = pgTable("files", {
  id: pk(),
  userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text().notNull(),
  mime: text().notNull(),
  sizeBytes: integer().notNull(),
  createdAt: createdAt(),
});

export const fileBlobs = pgTable("file_blobs", {
  fileId: uuid().primaryKey().references(() => files.id, { onDelete: "cascade" }),
  data: bytea().notNull(),
});

export const dailyPhotos = pgTable(
  "daily_photos",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    fileId: uuid().notNull().references(() => files.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    /** The set it belongs to, matched ignoring case. None is the set called "Everyday" (EVERYDAY in lib/photo-sets). */
    series: text(),
    /** Miscellaneous: in no set, and any number a day. */
    candid: boolean().notNull().default(false),
    caption: text(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("daily_photos_set_date_uq").on(t.userId, t.date, sql`lower(coalesce(${t.series}, 'Everyday'))`).where(sql`not ${t.candid}`)],
);

export const voiceNotes = pgTable(
  "voice_notes",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    fileId: uuid().notNull().references(() => files.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    durationSeconds: integer(),
    title: text(),
    note: text(),
    tags: text().array().notNull().default([]),
    promotedIdeaId: uuid().references(() => ideas.id, { onDelete: "set null" }),
    promotedNoteId: uuid().references(() => notes.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("voice_notes_user_date_idx").on(t.userId, t.date)],
);

import { events } from "./calendar";

export const eventPhotos = pgTable(
  "event_photos",
  {
    id: pk(),
    eventId: uuid().notNull().references(() => events.id, { onDelete: "cascade" }),
    fileId: uuid().notNull().references(() => files.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("event_photos_event_idx").on(t.eventId)],
);
