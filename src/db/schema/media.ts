import { sql } from "drizzle-orm";
import { date, index, integer, pgEnum, pgTable, smallint, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { files } from "./files";
import { createdAt, pk, updatedAt, users } from "./shared";

export const mediaKindEnum = pgEnum("media_kind", ["anime", "show", "movie", "manga", "manhwa", "manhua", "light_novel", "web_novel", "book", "game", "other"]);
export const mediaStatusEnum = pgEnum("media_status", ["planned", "in_progress", "completed", "dropped", "paused"]);

/** Things watched, read or played. Status, dates, a 1–10 rating and a comment; nothing derived. */
export const mediaItems = pgTable(
  "media_items",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: mediaKindEnum().notNull(),
    title: text().notNull(),
    status: mediaStatusEnum().notNull().default("planned"),
    /** Free text such as "ep 12/24" or "ch 88". */
    progress: text(),
    startedOn: date({ mode: "string" }),
    finishedOn: date({ mode: "string" }),
    rating: smallint(),
    anilistId: integer(),
    coverFileId: uuid().references(() => files.id, { onDelete: "set null" }),
    done: integer().notNull().default(0),
    total: integer(),
    comment: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("media_items_user_status_idx").on(t.userId, t.status),
    uniqueIndex("media_items_user_anilist_uq").on(t.userId, t.anilistId).where(sql`${t.anilistId} is not null`),
  ],
);
