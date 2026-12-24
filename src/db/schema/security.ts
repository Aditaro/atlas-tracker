/** Per-user second-factor state. Secrets are encrypted before this layer sees them. */
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

export const twoFactorAuth = pgTable("two_factor_auth", {
  userId: uuid().primaryKey().references(() => users.id, { onDelete: "cascade" }),
  /** AES-256-GCM encrypted TOTP seed; never return this column to a client. */
  encryptedSecret: text().notNull(),
  /** Null while a person is in the setup flow; non-null means login requires it. */
  verifiedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const twoFactorRecoveryCodes = pgTable(
  "two_factor_recovery_codes",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    /** bcrypt hash: recovery codes cannot be recovered from the database. */
    codeHash: text().notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("two_factor_recovery_codes_user_idx").on(t.userId)],
);
