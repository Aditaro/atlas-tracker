import { describe, expect, it } from "vitest";
import { monthlySpendSeries, netWorthTrend, spendInMonth, type NetWorthAccount } from "./finance";
import type { SummaryTransaction } from "@/lib/finance/summary";

const rs = (rupees: number) => Math.round(rupees * 100);

const tx = (
  partial: Partial<SummaryTransaction> & { amountMinor: number },
): SummaryTransaction => ({
  accountId: "current",
  date: "2026-08-14",
  categoryId: null,
  transferGroupId: null,
  ...partial,
});

describe("netWorthTrend", () => {
  const accounts: NetWorthAccount[] = [
    { id: "current", name: "Current", openingBalanceMinor: rs(1_000), createdAt: "2020-01-01" },
  ];

  it("includes a transaction dated exactly on the cutoff", () => {
    const trend = netWorthTrend(
      accounts,
      [tx({ date: "2026-08-31", amountMinor: rs(500) })],
      ["2026-08-31"],
    );
    expect(trend).toEqual([{ date: "2026-08-31", netWorthMinor: rs(1_500) }]);
  });

  it("excludes a transaction dated after the cutoff", () => {
    const trend = netWorthTrend(
      accounts,
      [tx({ date: "2026-09-01", amountMinor: rs(500) })],
      ["2026-08-31"],
    );
    expect(trend).toEqual([{ date: "2026-08-31", netWorthMinor: rs(1_000) }]);
  });

  it("an archived account is excluded from net worth", () => {
    const withArchived: NetWorthAccount[] = [
      ...accounts,
      {
        id: "old",
        name: "Closed",
        openingBalanceMinor: rs(9_999),
        archived: true,
        createdAt: "2020-01-01",
      },
    ];
    const trend = netWorthTrend(withArchived, [], ["2026-08-31"]);
    expect(trend).toEqual([{ date: "2026-08-31", netWorthMinor: rs(1_000) }]);
  });

  it("an account created after the cutoff is excluded — its opening balance has no history to net against", () => {
    // Added today with an opening balance set to its real current balance.
    // Without the createdAt guard, that balance would be misread as having
    // existed at every past snapshot, including one from before the account
    // did.
    const brandNew: NetWorthAccount[] = [
      ...accounts,
      { id: "new", name: "New", openingBalanceMinor: rs(5_000), createdAt: "2026-08-31" },
    ];
    const trend = netWorthTrend(brandNew, [], ["2026-01-01", "2026-08-31"]);
    expect(trend).toEqual([
      { date: "2026-01-01", netWorthMinor: rs(1_000) },
      { date: "2026-08-31", netWorthMinor: rs(6_000) },
    ]);
  });

  it("output order follows the input asOfDates order", () => {
    const trend = netWorthTrend(
      accounts,
      [tx({ date: "2026-07-15", amountMinor: rs(100) })],
      ["2026-08-31", "2026-06-30"],
    );
    expect(trend.map((t) => t.date)).toEqual(["2026-08-31", "2026-06-30"]);
    // the June cutoff predates the transaction, August's doesn't.
    expect(trend[0].netWorthMinor).toBe(rs(1_100));
    expect(trend[1].netWorthMinor).toBe(rs(1_000));
  });
});

describe("spendInMonth", () => {
  it("the current month is capped at today, not the month's end", () => {
    const { month, spendMinor } = spendInMonth(
      [
        tx({ date: "2026-08-05", amountMinor: -rs(100) }),
        // after today — must not count
        tx({ date: "2026-08-20", amountMinor: -rs(9_999) }),
      ],
      "2026-08-10",
      0,
    );
    expect(month).toBe("2026-08-01");
    expect(spendMinor).toBe(-rs(100));
  });

  it("a prior month is capped to the same day-of-month as today", () => {
    // today is the 10th, so one month back only counts up to the 10th of July.
    const { month, spendMinor } = spendInMonth(
      [
        tx({ date: "2026-07-05", amountMinor: -rs(50) }),
        tx({ date: "2026-07-25", amountMinor: -rs(9_999) }),
      ],
      "2026-08-10",
      1,
    );
    expect(month).toBe("2026-07-01");
    expect(spendMinor).toBe(-rs(50));
  });

  it("has history once a transaction exists by the cutoff", () => {
    const { hasHistory } = spendInMonth(
      [tx({ date: "2026-06-01", amountMinor: -rs(10) })],
      "2026-08-10",
      1,
    );
    expect(hasHistory).toBe(true);
  });

  it("has no history for a month before the account's first transaction", () => {
    // The account's first-ever row is in July; the account did not exist
    // two months back in June, so that month must not be treated as a real
    // zero-spend data point.
    const { hasHistory } = spendInMonth(
      [tx({ date: "2026-07-01", amountMinor: -rs(10) })],
      "2026-08-10",
      2,
    );
    expect(hasHistory).toBe(false);
  });

  it("has no history when there are no transactions at all", () => {
    expect(spendInMonth([], "2026-08-10", 0).hasHistory).toBe(false);
  });
});

describe("monthlySpendSeries", () => {
  it("returns oldest first, ending with the current month", () => {
    const series = monthlySpendSeries([], "2026-08-10", 4);
    expect(series.map((s) => s.month)).toEqual([
      "2026-05-01",
      "2026-06-01",
      "2026-07-01",
      "2026-08-01",
    ]);
  });

  it("flags months before the account's history as such", () => {
    // Only one real transaction, in the current month — the three prior
    // months predate it and must all be marked hasHistory: false so a
    // caller doing a "vs average" comparison knows to exclude them.
    const series = monthlySpendSeries(
      [tx({ date: "2026-08-10", amountMinor: -rs(200) })],
      "2026-08-10",
      4,
    );
    expect(series.map((s) => s.hasHistory)).toEqual([false, false, false, true]);
  });
});
