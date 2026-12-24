import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { createdAt, pk, users } from "./shared";

/** Local diagnostics; deliberately excluded from user-data exports. */
export const appLog = pgTable(
  "app_log",
  {
    id: pk(),
    userId: uuid().references(() => users.id, { onDelete: "cascade" }),
    area: text().notNull(),
    message: text().notNull(),
    digest: text(),
    createdAt: createdAt(),
  },
  (t) => [index("app_log_created_at_idx").on(t.createdAt)],
);
