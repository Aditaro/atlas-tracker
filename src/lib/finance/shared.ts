/**
 * shared.ts — the money module's wire shapes.
 *
 * One zod schema per payload, imported by both the client form and the route
 * handler, so validation cannot drift. Mirrors src/lib/habits-shared.ts.
 *
 * BROWSER-PORTABLE.
 */
import { z } from "zod";

import { isValidDateString } from "@/lib/dates";
import { tagsField } from "@/lib/voice-shared";

export const ACCOUNT_TYPES = [
  "checking",
  "savings",
  "credit_card",
  "cash",
  "investment",
  "loan",
  "other",
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Current account",
  savings: "Savings",
  credit_card: "Credit card",
  cash: "Cash",
  investment: "Investment",
  loan: "Loan",
  other: "Other",
};

/** Types whose natural balance is money you OWE, shown as a debt. */
export const LIABILITY_TYPES: ReadonlySet<AccountType> = new Set([
  "credit_card",
  "loan",
]);

export const CATEGORY_KINDS = ["income", "expense", "transfer"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/**
 * Amounts cross the wire as POSITIVE minor units with a separate direction.
 *
 * A signed field invites the two mistakes that are hardest to spot afterwards:
 * a form that forgets the sign records income as spending, and a typed "-500"
 * in an expense field flips it back to income. Direction is a choice the user
 * makes explicitly; the sign is derived from it here, in one place.
 */
const positiveMinor = z
  .number()
  .int("Amounts are whole minor units")
  .positive("Enter an amount")
  // ₹1 crore in paise. Larger than any single personal transaction, small
  // enough that a slipped decimal point is caught rather than stored.
  .max(1_000_000_000, "That looks too large — check the amount");

const dateField = z
  .string()
  .refine(isValidDateString, "Expected YYYY-MM-DD");

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().nullable();

/* ---------------------------------------------------------------- accounts */

export const accountInputSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(80),
  type: z.enum(ACCOUNT_TYPES).default("checking"),
  /**
   * Signed: a credit card you owe ₹18,742 on opens at −1874200. Not the
   * positive-plus-direction shape above, because an opening balance is a
   * position rather than a movement and the sign IS the meaning.
   */
  /*
   * Bounded by the `integer` column it lands in (int4 tops out at
   * 2,147,483,647). Validating wider than the column just moves the failure
   * from a readable 400 to an unhandled 500 that tells the user to check
   * their connection.
   */
  openingBalanceMinor: z
    .number()
    .int()
    .min(-2_000_000_000, "That's larger than an account can hold")
    .max(2_000_000_000, "That's larger than an account can hold")
    .default(0),
  color: optionalText(16),
  /** Leave out to keep the current one; null switches the check off. */
  keepMinimumMinor: z.number().int().positive().max(2_000_000_000).nullish(),
});
export type AccountInput = z.infer<typeof accountInputSchema>;

/* -------------------------------------------------------------- categories */

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(60),
  kind: z.enum(CATEGORY_KINDS).default("expense"),
  parentId: z.string().uuid().optional().nullable(),
  color: optionalText(16),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

/* ------------------------------------------------------------ transactions */

const baseFields = {
  /** Client-generated so a replayed write lands on the same row. */
  id: z.string().uuid().optional(),
  date: dateField,
  amountMinor: positiveMinor,
  note: optionalText(500),
};

export const transactionInputSchema = z.discriminatedUnion("kind", [
  z.object({
    ...baseFields,
    kind: z.literal("expense"),
    tags: tagsField.optional(),
    accountId: z.string().uuid("Pick an account"),
    payee: optionalText(120),
    categoryId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    ...baseFields,
    kind: z.literal("income"),
    tags: tagsField.optional(),
    accountId: z.string().uuid("Pick an account"),
    payee: optionalText(120),
    categoryId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    ...baseFields,
    kind: z.literal("transfer"),
    fromAccountId: z.string().uuid("Pick an account to move from"),
    toAccountId: z.string().uuid("Pick an account to move to"),
    /** The second leg's id, so a replayed transfer lands on both same rows. */
    toId: z.string().uuid().optional(),
  }),
]);
export type TransactionInput = z.infer<typeof transactionInputSchema>;

/**
 * Editing. `kind` is absent: a transaction cannot change between expense,
 * income and transfer, because a transfer is a PAIR of rows and the other two
 * are one. Turning one into the other is a delete and a re-entry, which is
 * also the only version a person can reason about afterwards.
 */
export const transactionPatchSchema = z.object({
  date: dateField.optional(),
  amountMinor: positiveMinor.optional(),
  /** Only meaningful on a non-transfer row. Ignored on a transfer leg. */
  direction: z.enum(["expense", "income"]).optional(),
  accountId: z.string().uuid().optional(),
  /*
   * Transfers name both sides by role rather than sending `accountId` for
   * "whichever leg you happened to open". A leg has no inherent from-ness —
   * the sign says which side it is — so an edit that only knew about "this
   * leg" could put both legs on one account, at which point the transfer
   * moves nothing and the money it should have moved has silently vanished
   * from the other account.
   */
  fromAccountId: z.string().uuid().optional(),
  toAccountId: z.string().uuid().optional(),
  payee: optionalText(120),
  categoryId: z.string().uuid().optional().nullable(),
  note: optionalText(500),
  cleared: z.boolean().optional(),
  tags: tagsField.optional(),
});
export type TransactionPatch = z.infer<typeof transactionPatchSchema>;

/**
 * The sign a direction stores. Income is positive, spend negative, so summing
 * a column is the balance and a transfer pair nets to zero on its own.
 */
export function signedAmount(
  direction: "expense" | "income",
  amountMinor: number,
): number {
  const magnitude = Math.abs(amountMinor);
  return direction === "income" ? magnitude : -magnitude;
}

/** Which way an existing signed row points. Zero counts as spend, arbitrarily. */
export function directionOf(amountMinor: number): "expense" | "income" {
  return amountMinor > 0 ? "income" : "expense";
}

/** "HDFC Current · Savings" — one line for a picker row. */
export function describeAccount(account: {
  name: string;
  type: AccountType;
}): string {
  return `${account.name} · ${ACCOUNT_TYPE_LABELS[account.type]}`;
}

/** One account's minimum balance for the month: your tick, beside what the records say. */
export type MinimumCheckData = { id: string; name: string; minimumMinor: number; balanceMinor: number; lowestMinor: number; kept: boolean };
