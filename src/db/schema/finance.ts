/**
 * finance.ts — accounts, categories, transactions, budgets, CSV imports.
 *
 * Money is `integer` minor units everywhere (`*_minor`). Transfers are two
 * rows sharing a `transfer_group_id`. `import_hash` (account+date+amount+payee)
 * makes re-importing an overlapping CSV a no-op.
 */
import { type AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, pk, updatedAt, users } from "./shared";

/* ------------------------------------------------------------------ enums */

export const accountTypeEnum = pgEnum("account_type", [
  "checking",
  "savings",
  "credit_card",
  "cash",
  "investment",
  "loan",
  "other",
]);

export const categoryKindEnum = pgEnum("category_kind", [
  "income",
  "expense",
  "transfer",
]);

export const transactionSourceEnum = pgEnum("transaction_source", [
  "manual",
  "csv",
  "recurring",
]);

export const budgetPeriodEnum = pgEnum("budget_period", [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
]);

/* ----------------------------------------------------------------- tables */

export const accounts = pgTable(
  "accounts",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    type: accountTypeEnum().notNull().default("checking"),
    currency: text().notNull().default("INR"),
    openingBalanceMinor: integer().notNull().default(0),
    /** A balance to stay above (a bank's minimum), or null for no check. */
    keepMinimumMinor: integer(),
    icon: text(),
    color: text(),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("accounts_user_idx").on(t.userId),
    index("accounts_archived_idx").on(t.userId, t.archived),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** Self-reference: one level of nesting in the UI, unbounded in the DB. */
    parentId: uuid().references((): AnyPgColumn => categories.id, {
      onDelete: "set null",
    }),
    kind: categoryKindEnum().notNull().default("expense"),
    icon: text(),
    color: text(),
    archived: boolean().notNull().default(false),
    sort: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("categories_user_idx").on(t.userId),
    index("categories_parent_idx").on(t.parentId),
    uniqueIndex("categories_user_name_kind_uq").on(t.userId, t.name, t.kind),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    /** Calendar day the money moved. Day-granular on purpose. */
    date: date({ mode: "string" }).notNull(),
    /** Signed minor units: negative = money out, positive = money in. */
    amountMinor: integer().notNull(),
    payee: text(),
    categoryId: uuid().references(() => categories.id, {
      onDelete: "set null",
    }),
    note: text(),
    /** Two rows sharing this id are the legs of one transfer. */
    transferGroupId: uuid(),
    source: transactionSourceEnum().notNull().default("manual"),
    /** Money put into an investment: it left the account, but it was not spent. */
    invested: boolean().notNull().default(false),
    /** hash(account, date, amount, payee) — dedupes overlapping CSV imports. */
    importHash: text(),
    cleared: boolean().notNull().default(false),
    /** Lowercase, no #. Several are fine: "food", "office". */
    tags: text().array().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("transactions_user_date_idx").on(t.userId, t.date),
    index("transactions_date_idx").on(t.date),
    index("transactions_account_idx").on(t.accountId),
    index("transactions_account_date_idx").on(t.accountId, t.date),
    index("transactions_category_idx").on(t.categoryId),
    index("transactions_transfer_group_idx").on(t.transferGroupId),
    uniqueIndex("transactions_import_hash_uq").on(t.accountId, t.importHash),
  ],
);

export const budgets = pgTable(
  "budgets",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid()
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    period: budgetPeriodEnum().notNull().default("monthly"),
    amountMinor: integer().notNull(),
    startsOn: date({ mode: "string" }).notNull(),
    endsOn: date({ mode: "string" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("budgets_user_idx").on(t.userId),
    index("budgets_category_idx").on(t.categoryId),
    index("budgets_starts_on_idx").on(t.startsOn),
    uniqueIndex("budgets_category_period_start_uq").on(
      t.categoryId,
      t.period,
      t.startsOn,
    ),
  ],
);

export const csvImports = pgTable(
  "csv_imports",
  {
    id: pk(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    filename: text().notNull(),
    /** Column-mapping chosen in the import wizard, replayable next time. */
    mappingJson: jsonb(),
    rowCount: integer().notNull().default(0),
    importedCount: integer().notNull().default(0),
    skippedCount: integer().notNull().default(0),
    importedAt: createdAt(),
  },
  (t) => [
    index("csv_imports_user_idx").on(t.userId),
    index("csv_imports_account_idx").on(t.accountId),
    index("csv_imports_imported_at_idx").on(t.importedAt),
  ],
);
