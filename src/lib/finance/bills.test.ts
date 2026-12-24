import { describe, expect, it } from "vitest";
import { billSchema, billStatus, dueDates, investmentSummary, monthlyCost } from "./bills";

const monthly = { cadence: "monthly" as const, dayOfMonth: 31, monthOfYear: null };
describe("bills", () => {
  it("clamps the 31st to the month's last day", () => {
    expect(dueDates(monthly, "2026-01-01", "2026-03-31")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(dueDates({ cadence: "yearly", dayOfMonth: 29, monthOfYear: 2 }, "2027-01-01", "2028-12-31")).toEqual(["2027-02-28", "2028-02-29"]);
  });
  it("flags a missed bill, then moves on once paid", () => {
    const rule = { cadence: "monthly" as const, dayOfMonth: 5, monthOfYear: null };
    expect(billStatus(rule, new Set(), "2026-12-10", "2026-01-01").dueOn).toBe("2026-11-05");
    const s = billStatus(rule, new Set(["2026-10-05", "2026-11-05"]), "2026-12-10", "2026-01-01");
    expect(s).toEqual({ dueOn: "2026-12-05", state: "overdue", inDays: -5 });
    expect(billStatus(rule, new Set(["2026-10-05", "2026-11-05", "2026-12-05"]), "2026-12-10", "2026-01-01")).toEqual({ dueOn: "2027-01-05", state: "upcoming", inDays: 26 });
    expect(billStatus(rule, new Set(["2026-10-05", "2026-11-05"]), "2026-12-05", "2026-01-01").state).toBe("due");
  });
  it("doesn't flag cycles before the bill existed", () => {
    expect(billStatus({ cadence: "monthly", dayOfMonth: 5, monthOfYear: null }, new Set(), "2026-12-10", "2026-12-08").dueOn).toBe("2027-01-05");
  });
  it("validates and totals", () => {
    const base = { accountId: "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b60", name: "Rent", amountMinor: 100 };
    expect(billSchema.safeParse({ ...base, cadence: "yearly", dayOfMonth: 1 }).success).toBe(false);
    expect(billSchema.safeParse({ ...base, cadence: "monthly", dayOfMonth: 1, monthOfYear: 3 }).success).toBe(false);
    expect(billSchema.safeParse({ ...base, cadence: "yearly", dayOfMonth: 31, monthOfYear: 4 }).success).toBe(false);
    expect(monthlyCost([{ amountMinor: 1000, cadence: "monthly" }, { amountMinor: 1200, cadence: "yearly" }])).toBe(1100);
  });
});

describe("investmentSummary", () => {
  it("derives invested, value and gain", () => {
    const r = investmentSummary([
      { date: "2026-01-01", kind: "contribution", amountMinor: 100000 },
      { date: "2026-02-01", kind: "contribution", amountMinor: 100000 },
      { date: "2026-02-15", kind: "valuation", amountMinor: 190000 },
      { date: "2026-03-15", kind: "valuation", amountMinor: 230000 },
    ]);
    expect(r).toEqual({ invested: 200000, value: 230000, valueDate: "2026-03-15", gain: 30000, gainPct: 15 });
    expect(investmentSummary([{ date: "2026-01-01", kind: "contribution", amountMinor: 5 }]).gain).toBeNull();
  });
});
