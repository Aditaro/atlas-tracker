import { describe, expect, it } from "vitest";

import {
  accountBalances,
  compareSpend,
  groupByDay,
  netWorth,
  runningSpend,
  spendByCategory,
  summarise,
  type SummaryTransaction,
} from "./summary";

/** ₹ amounts as minor units, so the tests read in rupees. */
const rs = (rupees: number) => Math.round(rupees * 100);

const tx = (
  partial: Partial<SummaryTransaction> & { amountMinor: number },
): SummaryTransaction => ({
  accountId: "current",
  date: "2024-08-14",
  categoryId: null,
  transferGroupId: null,
  ...partial,
});

const ACCOUNTS = [
  { id: "current", name: "HDFC Current", openingBalanceMinor: rs(10_000) },
  { id: "savings", name: "Rainy Day", openingBalanceMinor: rs(50_000) },
  { id: "credit", name: "Amex", openingBalanceMinor: rs(-2_000) },
];

describe("accountBalances", () => {
  it("is opening balance plus every transaction on that account", () => {
    const balances = accountBalances(ACCOUNTS, [
      tx({ accountId: "current", amountMinor: rs(-1_500) }),
      tx({ accountId: "current", amountMinor: rs(-500) }),
      tx({ accountId: "savings", amountMinor: rs(2_000) }),
    ]);
    expect(balances.map((b) => b.balanceMinor)).toEqual([
      rs(8_000),
      rs(52_000),
      rs(-2_000),
    ]);
    expect(balances[0].transactionCount).toBe(2);
    expect(balances[2].transactionCount).toBe(0);
  });

  it("takes a row that adds up many as that many", () => {
    const [current] = accountBalances(ACCOUNTS, [tx({ amountMinor: rs(-2_000), rows: 12 }), tx({ amountMinor: rs(-500) })]);
    expect([current.balanceMinor, current.transactionCount]).toEqual([rs(7_500), 13]);
  });

  it("moves BOTH accounts on a transfer", () => {
    /*
     * The trap the summary side exists to avoid is excluding transfers
     * everywhere. A transfer is not spending, but it certainly moves money:
     * a balance that ignored it would stop matching the bank.
     */
    const balances = accountBalances(ACCOUNTS, [
      tx({ accountId: "current", amountMinor: rs(-5_000), transferGroupId: "g1" }),
      tx({ accountId: "savings", amountMinor: rs(5_000), transferGroupId: "g1" }),
    ]);
    expect(balances[0].balanceMinor).toBe(rs(5_000));
    expect(balances[1].balanceMinor).toBe(rs(55_000));
  });

  it("ignores transactions for accounts it was not given", () => {
    // Otherwise a filtered account list would show totals that don't add up to
    // the rows on screen.
    const balances = accountBalances([ACCOUNTS[0]], [
      tx({ accountId: "current", amountMinor: rs(-100) }),
      tx({ accountId: "somewhere-else", amountMinor: rs(-99_999) }),
    ]);
    expect(balances[0].balanceMinor).toBe(rs(9_900));
  });

  it("handles an empty account list and empty transactions", () => {
    expect(accountBalances([], [])).toEqual([]);
    expect(accountBalances(ACCOUNTS, [])[1].balanceMinor).toBe(rs(50_000));
  });
});

describe("netWorth", () => {
  it("subtracts debts without a special case", () => {
    expect(netWorth(accountBalances(ACCOUNTS, []))).toBe(rs(58_000));
  });

  it("leaves archived accounts out", () => {
    const withClosed = [
      ...ACCOUNTS,
      { id: "old", name: "Closed", openingBalanceMinor: rs(9_999), archived: true },
    ];
    expect(netWorth(accountBalances(withClosed, []))).toBe(rs(58_000));
  });
});

describe("summarise", () => {
  it("splits income from spend", () => {
    const summary = summarise([
      tx({ amountMinor: rs(80_000) }),
      tx({ amountMinor: rs(-2_480) }),
      tx({ amountMinor: rs(-649) }),
    ]);
    expect(summary.incomeMinor).toBe(rs(80_000));
    expect(summary.spendMinor).toBe(rs(-3_129));
    expect(summary.netMinor).toBe(rs(76_871));
    expect(summary.count).toBe(3);
  });

  it("counts NEITHER leg of a transfer as income or spend", () => {
    /*
     * The headline trap. Moving ₹50,000 into savings would otherwise read as
     * ₹50,000 spent and ₹50,000 earned in the same month, and every figure on
     * the screen would be a lie the first time a credit card was paid.
     */
    const summary = summarise([
      tx({ amountMinor: rs(80_000) }),
      tx({ amountMinor: rs(-2_000) }),
      tx({ accountId: "current", amountMinor: rs(-50_000), transferGroupId: "g1" }),
      tx({ accountId: "savings", amountMinor: rs(50_000), transferGroupId: "g1" }),
    ]);
    expect(summary.incomeMinor).toBe(rs(80_000));
    expect(summary.spendMinor).toBe(rs(-2_000));
    expect(summary.netMinor).toBe(rs(78_000));
    expect(summary.count).toBe(2);
  });

  it("reports a transfer once, not once per leg", () => {
    const summary = summarise([
      tx({ accountId: "current", amountMinor: rs(-50_000), transferGroupId: "g1" }),
      tx({ accountId: "savings", amountMinor: rs(50_000), transferGroupId: "g1" }),
      tx({ accountId: "current", amountMinor: rs(-4_000), transferGroupId: "g2" }),
      tx({ accountId: "cash", amountMinor: rs(4_000), transferGroupId: "g2" }),
    ]);
    expect(summary.transferredMinor).toBe(rs(54_000));
  });

  it("counts a transfer whose other leg is outside the period", () => {
    // A month boundary can split a pair. One leg still means one transfer, and
    // still must not become spending.
    const summary = summarise([
      tx({ amountMinor: rs(-50_000), transferGroupId: "g1" }),
    ]);
    expect(summary.spendMinor).toBe(0);
    expect(summary.transferredMinor).toBe(rs(50_000));
  });

  it("is all zeroes for an empty month rather than throwing", () => {
    expect(summarise([])).toEqual({
      incomeMinor: 0,
      spendMinor: 0,
      netMinor: 0,
      transferredMinor: 0,
      count: 0,
    });
  });

  it("keeps exact integers on amounts that would lose precision as floats", () => {
    // 0.1 + 0.2 territory: in minor units this must be exact, always.
    const summary = summarise([
      tx({ amountMinor: -10 }),
      tx({ amountMinor: -20 }),
      tx({ amountMinor: -1 }),
    ]);
    expect(summary.spendMinor).toBe(-31);
  });
});

describe("runningSpend", () => {
  it("adds up day by day, without income or transfers", () => {
    const rows = [
      tx({ date: "2024-08-02", amountMinor: rs(-100) }),
      tx({ date: "2024-08-02", amountMinor: rs(-50) }),
      tx({ date: "2024-08-03", amountMinor: rs(900) }),
      tx({ date: "2024-08-03", amountMinor: rs(-500), transferGroupId: "t" }),
      tx({ date: "2024-08-04", amountMinor: rs(-25) }),
      tx({ date: "2024-07-31", amountMinor: rs(-7) }),
    ];
    expect(runningSpend(rows, "2024-08-01", "2024-08-04")).toEqual([0, rs(150), rs(150), rs(175)]);
  });
});

describe("spendByCategory", () => {
  const CATEGORIES = [
    { id: "food", name: "Food", color: "#eb6834" },
    { id: "rent", name: "Rent", color: null },
  ];

  it("rolls spend up per category, largest first, with shares", () => {
    const totals = spendByCategory(
      [
        tx({ amountMinor: rs(-2_000), categoryId: "food" }),
        tx({ amountMinor: rs(-1_000), categoryId: "food" }),
        tx({ amountMinor: rs(-7_000), categoryId: "rent" }),
      ],
      CATEGORIES,
    );
    expect(totals.map((t) => t.name)).toEqual(["Rent", "Food"]);
    expect(totals[0].amountMinor).toBe(rs(7_000));
    expect(totals[1].amountMinor).toBe(rs(3_000));
    expect(totals[1].count).toBe(2);
    expect(totals[0].share).toBeCloseTo(0.7);
    expect(totals[1].share).toBeCloseTo(0.3);
    expect(totals.reduce((sum, t) => sum + t.share, 0)).toBeCloseTo(1);
  });

  it("reports positive amounts, not the stored negatives", () => {
    const [total] = spendByCategory(
      [tx({ amountMinor: rs(-500), categoryId: "food" })],
      CATEGORIES,
    );
    expect(total.amountMinor).toBe(rs(500));
  });

  it("keeps uncategorised spend visible instead of dropping it", () => {
    const totals = spendByCategory(
      [
        tx({ amountMinor: rs(-500), categoryId: "food" }),
        tx({ amountMinor: rs(-900), categoryId: null }),
      ],
      CATEGORIES,
    );
    expect(totals[0]).toMatchObject({ categoryId: null, name: "Uncategorised" });
    expect(totals[0].amountMinor).toBe(rs(900));
  });

  it("excludes income and transfers", () => {
    const totals = spendByCategory(
      [
        tx({ amountMinor: rs(80_000), categoryId: "food" }),
        tx({ amountMinor: rs(-50_000), categoryId: "food", transferGroupId: "g1" }),
        tx({ amountMinor: rs(-300), categoryId: "food" }),
      ],
      CATEGORIES,
    );
    expect(totals).toHaveLength(1);
    expect(totals[0].amountMinor).toBe(rs(300));
  });

  it("names a category that no longer exists rather than crashing", () => {
    // Deleting a category sets transactions.category_id to null, but a stale
    // read can still arrive here mid-flight.
    const [total] = spendByCategory(
      [tx({ amountMinor: rs(-100), categoryId: "deleted" })],
      CATEGORIES,
    );
    expect(total.name).toBe("Uncategorised");
  });

  it("returns nothing, and no NaN share, for a month with no spend", () => {
    expect(spendByCategory([tx({ amountMinor: rs(1_000) })], CATEGORIES)).toEqual([]);
  });
});

describe("groupByDay", () => {
  it("groups into days, newest first, with a net per day", () => {
    const groups = groupByDay([
      { date: "2024-08-14", amountMinor: rs(-100) },
      { date: "2024-08-16", amountMinor: rs(-250) },
      { date: "2024-08-14", amountMinor: rs(-400) },
    ]);
    expect(groups.map((g) => g.date)).toEqual(["2024-08-16", "2024-08-14"]);
    expect(groups[1].transactions).toHaveLength(2);
    expect(groups[1].netMinor).toBe(rs(-500));
  });

  it("keeps the order it was given within a day", () => {
    const groups = groupByDay([
      { date: "2024-08-14", amountMinor: 1 },
      { date: "2024-08-14", amountMinor: 2 },
    ]);
    expect(groups[0].transactions.map((t) => t.amountMinor)).toEqual([1, 2]);
  });

  it("is empty for no transactions", () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe("compareSpend", () => {
  const period = (spend: number) => summarise([tx({ amountMinor: spend })]);

  it("reads positive when this period spent more", () => {
    const change = compareSpend(period(rs(-5_000)), period(rs(-4_000)));
    expect(change?.deltaMinor).toBe(rs(1_000));
    expect(change?.changeRatio).toBeCloseTo(0.25);
  });

  it("reads negative when this period spent less", () => {
    const change = compareSpend(period(rs(-3_000)), period(rs(-4_000)));
    expect(change?.deltaMinor).toBe(rs(-1_000));
    expect(change?.changeRatio).toBeCloseTo(-0.25);
  });

  it("says nothing rather than dividing by zero on a first month", () => {
    expect(compareSpend(period(rs(-5_000)), summarise([]))).toBeNull();
  });
});
