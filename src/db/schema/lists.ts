import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { files } from "./files";
import { createdAt, pk, updatedAt, users } from "./shared";

/** Things worth keeping, such as watches you like or books to read. */
export const lists = pgTable("lists", {
  id: pk(),
  userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("lists_user_idx").on(t.userId, t.updatedAt)]);

/** The picture is a file of its own: whoever deletes the item, or its list, deletes that too. */
export const listItems = pgTable("list_items", {
  id: pk(),
  listId: uuid().notNull().references(() => lists.id, { onDelete: "cascade" }),
  title: text().notNull(),
  url: text(),
  note: text(),
  fileId: uuid().references(() => files.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("list_items_list_idx").on(t.listId, t.createdAt)]);
