import { describe, expect, it } from "vitest";
import { billStatus, dueDates, growth, investmentSummary, monthlyCost, monthlyPlan, portfolio } from "./bills";
import { billSchema, investSchema } from "./bill-schemas";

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
  it("money added after the last value is not a loss", () => {
    const worth = { date: "2026-12-01", kind: "valuation", amountMinor: 110000 };
    const before = { date: "2026-11-01", kind: "contribution", amountMinor: 100000 }, after = { date: "2026-12-05", kind: "contribution", amountMinor: 10000 };
    expect(investmentSummary([before, worth])).toMatchObject({ value: 110000, gain: 10000 });
    expect(investmentSummary([before, worth, after])).toMatchObject({ invested: 110000, value: 120000, gain: 10000 });
  });
  it("adds investments up, counting an unvalued one at what went in", () => {
    expect(portfolio([{ invested: 1000, value: 1200 }, { invested: 500, value: null }])).toEqual({ invested: 1500, value: 1700, gain: 200, gainPct: 13.3 });
    expect(portfolio([{ invested: 500, value: null }])).toEqual({ invested: 500, value: null, gain: null, gainPct: null });
  });
  it("plans a month without counting anything twice", () => {
    const pay = (kind: string, amountMinor: number, categoryId: string | null = null, cadence = "monthly") => ({ kind, amountMinor, categoryId, cadence });
    const base = { salary: 1000, sips: 100, wish: 40 }, protein = { id: "p", name: "Protein", amountMinor: 200 }, subs = { id: "s", name: "subscriptions", amountMinor: 50 }, rent = { id: "r", name: "Rent", amountMinor: 300 };
    expect(monthlyPlan({ ...base, going: [pay("subscription", 60)], budgets: [protein, subs] })).toEqual({ salary: 1000, setAside: 200, free: 600 });
    expect(monthlyPlan({ ...base, going: [pay("bill", 300)], budgets: [subs] })).toEqual({ salary: 1000, setAside: 50, free: 510 });
    expect(monthlyPlan({ ...base, going: [pay("bill", 300, "r"), pay("bill", 1200, null, "yearly")], budgets: [rent] })).toEqual({ salary: 1000, setAside: 0, free: 460 });
  });
  it("needs exactly one of an investment or a new name", () => {
    const base = { id: "7b0c3d52-5a55-4c86-9d43-0e6a1c0a7c11", accountId: "7b0c3d52-5a55-4c86-9d43-0e6a1c0a7c12", date: "2026-12-24", amountMinor: 100 };
    expect(investSchema.safeParse({ ...base, name: "Index fund" }).success).toBe(true);
    expect(investSchema.safeParse(base).success).toBe(false);
    expect(investSchema.safeParse({ ...base, name: "x", investmentId: base.id }).success).toBe(false);
    expect(investSchema.safeParse({ ...base, name: "x", amountMinor: 0 }).success).toBe(false);
  });
});

describe("growth", () => {
  const put = (date: string, amountMinor: number) => ({ date, kind: "contribution", amountMinor }), worth = (date: string, amountMinor: number) => ({ date, kind: "valuation", amountMinor });
  it("follows worth and money put in, month by month, up to today", () => {
    expect(growth([[put("2026-10-05", 1000), worth("2026-11-20", 1300)], [put("2026-12-02", 500)]], "2026-12-29")).toEqual([
      { date: "2026-10-31", invested: 1000, worth: 1000 }, { date: "2026-11-30", invested: 1000, worth: 1300 }, { date: "2026-12-29", invested: 1500, worth: 1800 },
    ]);
  });
  it("has nothing to draw before the first entry, and stops at the most it is asked for", () => {
    expect(growth([], "2026-12-29")).toEqual([]);
    expect(growth([[put("2027-01-05", 1)]], "2026-12-29")).toEqual([]);
    expect(growth([[put("2020-01-05", 1)]], "2026-12-29", 6)).toHaveLength(6);
  });
});

describe("a value and money in on the same day", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 1, h));
  const put = { date: "2026-11-01", kind: "contribution", amountMinor: 1000000, createdAt: at(1) }, worth = { date: "2026-12-01", kind: "valuation", amountMinor: 1050000, createdAt: at(2) };
  it("money added after the value is not a loss", () => expect(investmentSummary([put, worth, { date: "2026-12-01", kind: "contribution", amountMinor: 500000, createdAt: at(3) }])).toMatchObject({ invested: 1500000, value: 1550000, gain: 50000 }));
  it("money added before it is already counted", () => expect(investmentSummary([put, { date: "2026-12-01", kind: "contribution", amountMinor: 20000, createdAt: at(1) }, worth])).toMatchObject({ value: 1050000, gain: 30000 }));
});
