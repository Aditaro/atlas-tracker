import { boolean, date, index, integer, pgTable, smallint, text, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { accounts, categories, transactions } from "./finance";
import { createdAt, pk, users } from "./shared";

export const recurringBills = pgTable(
  "recurring_bills",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid().notNull().references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: uuid().references(() => categories.id, { onDelete: "set null" }),
    name: text().notNull(),
    amountMinor: integer().notNull(),
    cadence: text().notNull(),
    dayOfMonth: smallint().notNull(),
    monthOfYear: smallint(),
    active: boolean().notNull().default(true),
    /** bill, subscription, sip or salary. Salary is the only one that comes in. */
    kind: text().notNull().default("bill"),
    /** For a SIP: the investment each payment adds to. */
    investmentId: uuid().references((): AnyPgColumn => investments.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("recurring_bills_user_idx").on(t.userId)],
);

export const billPayments = pgTable(
  "bill_payments",
  {
    id: pk(),
    billId: uuid().notNull().references(() => recurringBills.id, { onDelete: "cascade" }),
    dueOn: date({ mode: "string" }).notNull(),
    transactionId: uuid().references(() => transactions.id, { onDelete: "set null" }),
    investmentEntryId: uuid().references((): AnyPgColumn => investmentEntries.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("bill_payments_bill_due_uq").on(t.billId, t.dueOn)],
);

export const investments = pgTable(
  "investments",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    kind: text().notNull(),
    archived: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("investments_user_name_uq").on(t.userId, sql`lower(${t.name})`)],
);

export const investmentEntries = pgTable(
  "investment_entries",
  {
    id: pk(),
    investmentId: uuid().notNull().references(() => investments.id, { onDelete: "cascade" }),
    date: date({ mode: "string" }).notNull(),
    kind: text().notNull(),
    amountMinor: integer().notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index("investment_entries_inv_date_idx").on(t.investmentId, t.date)],
);

/** A tick for "I kept the minimum in this account this month". A row means yes. */
export const minimumChecks = pgTable(
  "minimum_checks",
  {
    id: pk(),
    accountId: uuid().notNull().references(() => accounts.id, { onDelete: "cascade" }),
    /** First day of the month. */
    month: date({ mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("minimum_checks_account_month_uq").on(t.accountId, t.month)],
);

/** Something you want to buy. It counts as bought while its purchase exists, so deleting that puts it back on the list. */
export const wishes = pgTable(
  "wishes",
  {
    id: pk(),
    userId: uuid().notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    priceMinor: integer().notNull(),
    /** What you have kept for it so far. A note to yourself: no money moves. */
    savedMinor: integer().notNull().default(0),
    wantBy: date({ mode: "string" }),
    categoryId: uuid().references(() => categories.id, { onDelete: "set null" }),
    note: text(),
    /** Lower is saved for first. */
    sort: integer().notNull().default(0),
    transactionId: uuid().references(() => transactions.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("wishes_user_idx").on(t.userId, t.sort)],
);
