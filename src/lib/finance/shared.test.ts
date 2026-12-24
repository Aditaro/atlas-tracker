import { describe, expect, it } from "vitest";
import {
  ACCOUNT_TYPES,
  accountInputSchema,
  categoryInputSchema,
  describeAccount,
  directionOf,
  signedAmount,
  transactionInputSchema,
  transactionPatchSchema,
} from "./shared";

const accountId = "00000000-0000-4000-8000-000000000001";
const otherAccountId = "00000000-0000-4000-8000-000000000002";
const transactionId = "00000000-0000-4000-8000-000000000003";
const validExpense = {
  kind: "expense",
  date: "2026-12-23",
  amountMinor: 100,
  accountId,
};

describe("accountInputSchema", () => {
  it("applies account defaults and trims text", () => {
    const result = accountInputSchema.parse({ name: "  Everyday  ", color: "  blue  " });
    expect(result).toMatchObject({
      name: "Everyday",
      type: "checking",
      openingBalanceMinor: 0,
      color: "blue",
    });
  });

  it("accepts every account type and signed opening-balance boundaries", () => {
    for (const type of ACCOUNT_TYPES) {
      expect(accountInputSchema.safeParse({ name: "Account", type }).success).toBe(true);
    }
    for (const openingBalanceMinor of [-2_000_000_000, 2_000_000_000]) {
      expect(accountInputSchema.safeParse({ name: "Account", openingBalanceMinor }).success).toBe(true);
    }
    expect(accountInputSchema.safeParse({
      name: "x".repeat(80),
      color: "x".repeat(16),
      openingBalanceMinor: -100,
    }).success).toBe(true);
  });

  it("rejects invalid account fields", () => {
    const invalid = [
      { name: " " },
      { name: "x".repeat(81) },
      { type: "crypto" },
      { openingBalanceMinor: -2_000_000_001 },
      { openingBalanceMinor: 2_000_000_001 },
      { openingBalanceMinor: 1.5 },
      { color: "x".repeat(17) },
    ];
    for (const override of invalid) {
      expect(accountInputSchema.safeParse({ name: "Account", ...override }).success).toBe(false);
    }
  });
});

describe("categoryInputSchema", () => {
  it("defaults to expense and accepts optional parent and colour", () => {
    expect(categoryInputSchema.parse({ name: "  Food  " })).toMatchObject({
      name: "Food",
      kind: "expense",
    });
    expect(categoryInputSchema.safeParse({
      name: "x".repeat(60),
      kind: "income",
      parentId: accountId,
      color: "x".repeat(16),
    }).success).toBe(true);
    expect(categoryInputSchema.safeParse({ name: "Food", kind: "transfer", parentId: null }).success).toBe(true);
  });

  it("rejects invalid category fields", () => {
    const invalid = [
      { name: " " },
      { name: "x".repeat(61) },
      { kind: "other" },
      { parentId: "bad" },
      { color: "x".repeat(17) },
    ];
    for (const override of invalid) {
      expect(categoryInputSchema.safeParse({ name: "Food", ...override }).success).toBe(false);
    }
  });
});

describe("transactionInputSchema", () => {
  it("accepts expense, income, and transfer payloads", () => {
    expect(transactionInputSchema.safeParse({
      ...validExpense,
      id: transactionId,
      amountMinor: 1_000_000_000,
      payee: "Shop",
      categoryId: otherAccountId,
      note: "Dinner",
    }).success).toBe(true);
    expect(transactionInputSchema.safeParse({ ...validExpense, kind: "income" }).success).toBe(true);
    expect(transactionInputSchema.safeParse({
      id: transactionId,
      kind: "transfer",
      date: "2028-02-29",
      amountMinor: 1,
      fromAccountId: accountId,
      toAccountId: otherAccountId,
      toId: otherAccountId,
      note: null,
    }).success).toBe(true);
  });

  it("trims transaction text", () => {
    const result = transactionInputSchema.parse({
      ...validExpense,
      payee: "  Shop  ",
      note: "  Dinner  ",
    });
    expect(result).toMatchObject({ payee: "Shop", note: "Dinner" });
  });

  it("enforces positive whole minor units and their upper bound", () => {
    for (const amountMinor of [1, 1_000_000_000]) {
      expect(transactionInputSchema.safeParse({ ...validExpense, amountMinor }).success).toBe(true);
    }
    for (const amountMinor of [0, -1, 1.5, 1_000_000_001]) {
      expect(transactionInputSchema.safeParse({ ...validExpense, amountMinor }).success).toBe(false);
    }
  });

  it("rejects bad dates, ids, kinds, and oversized text", () => {
    const invalid = [
      { date: "2026-02-29" },
      { date: "2026-12-32" },
      { id: "bad" },
      { accountId: "bad" },
      { categoryId: "bad" },
      { kind: "other" },
      { payee: "x".repeat(121) },
      { note: "x".repeat(501) },
    ];
    for (const override of invalid) {
      expect(transactionInputSchema.safeParse({ ...validExpense, ...override }).success).toBe(false);
    }
    expect(transactionInputSchema.safeParse({
      kind: "transfer",
      date: "2026-12-23",
      amountMinor: 100,
      fromAccountId: accountId,
      toAccountId: "bad",
    }).success).toBe(false);
  });
});

describe("transactionPatchSchema", () => {
  it("allows an empty patch and valid partial fields", () => {
    expect(transactionPatchSchema.parse({})).toEqual({});
    expect(transactionPatchSchema.safeParse({
      date: "2028-02-29",
      amountMinor: 1_000_000_000,
      direction: "income",
      accountId,
      fromAccountId: accountId,
      toAccountId: otherAccountId,
      payee: null,
      categoryId: null,
      note: null,
      cleared: true,
    }).success).toBe(true);
  });

  it("rejects invalid patch values", () => {
    const invalid = [
      { date: "2026-02-29" },
      { amountMinor: 0 },
      { amountMinor: -1 },
      { amountMinor: 1.5 },
      { direction: "transfer" },
      { accountId: "bad" },
      { fromAccountId: "bad" },
      { toAccountId: "bad" },
      { categoryId: "bad" },
      { payee: "x".repeat(121) },
      { note: "x".repeat(501) },
      { cleared: "yes" },
    ];
    for (const override of invalid) {
      expect(transactionPatchSchema.safeParse(override).success).toBe(false);
    }
  });
});

describe("transaction direction helpers", () => {
  it("derives signs from direction even for negative input", () => {
    expect(signedAmount("income", 100)).toBe(100);
    expect(signedAmount("income", -100)).toBe(100);
    expect(signedAmount("expense", 100)).toBe(-100);
    expect(signedAmount("expense", -100)).toBe(-100);
  });

  it("reads only positive values as income", () => {
    expect(directionOf(1)).toBe("income");
    expect(directionOf(0)).toBe("expense");
    expect(directionOf(-1)).toBe("expense");
  });
});

describe("describeAccount", () => {
  it("combines the account name and display label", () => {
    expect(describeAccount({ name: "HDFC Current", type: "savings" })).toBe(
      "HDFC Current · Savings",
    );
    expect(describeAccount({ name: "Visa", type: "credit_card" })).toBe("Visa · Credit card");
  });
});
