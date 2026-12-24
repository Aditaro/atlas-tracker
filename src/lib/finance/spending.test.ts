import { describe, expect, it } from "vitest";
import { groupSpending, monthlySpending, pieSlices, spendRange, spendSince, type Spend } from "./spending";

const spend = (over: Partial<Spend>): Spend => ({ id: "x", date: "2026-12-05", amountMinor: 100, categoryId: null, categoryName: null, payee: null, tags: [], ...over });

describe("spending", () => {
  it("reads a month, a stretch, and falls back to this month", () => {
    expect(spendRange("2026-08", "2026-12-24")).toEqual({ when: "2026-08", from: "2026-08-01", to: "2026-08-31" });
    expect(spendRange(undefined, "2026-12-24")).toEqual({ when: "2026-12", from: "2026-12-01", to: "2026-12-24" });
    for (const odd of ["2027-03", "2026-13", "junk"]) expect(spendRange(odd, "2026-12-24").when).toBe("2026-12");
    expect(spendRange("3m", "2026-01-15").from).toBe("2025-11-01");
    expect(spendRange("12m", "2026-12-24").from).toBe("2026-01-01");
    expect(spendRange("all", "2026-12-24").from).toBeNull();
    expect(["2026-08", "12m", "all"].map((w) => spendSince(spendRange(w, "2026-12-24")))).toEqual(["2026-03-01", "2026-01-01", null]);
  });
  it("groups by category and shop so the parts add up to the whole", () => {
    const rows = [spend({ categoryId: "a", categoryName: "Food", payee: "Swiggy", amountMinor: 300 }), spend({ categoryId: "a", categoryName: "Food", payee: " swiggy", amountMinor: 100 }), spend({ amountMinor: 600 })];
    const byCategory = groupSpending(rows, "category");
    expect(byCategory.groups.map((g) => [g.name, g.amountMinor, g.count, g.share])).toEqual([["No category", 600, 1, 0.6], ["Food", 400, 2, 0.4]]);
    expect(groupSpending(rows, "shop").groups.map((g) => [g.name, g.amountMinor])).toEqual([["No name", 600], ["Swiggy", 400]]);
  });
  it("counts a purchase in full under each of its tags, and says they overlap", () => {
    const { groups, totalMinor, overlaps } = groupSpending([spend({ tags: ["food", "office"], amountMinor: 200 }), spend({ tags: ["food"] }), spend({})], "tag");
    expect(groups.map((g) => [g.name, g.amountMinor])).toEqual([["food", 300], ["office", 200], ["No tag", 100]]);
    expect([totalMinor, overlaps]).toEqual([400, true]);
    expect(groups.map((g) => g.share)).toEqual([300 / 600, 200 / 600, 100 / 600]);
    expect(groupSpending([], "tag")).toEqual({ groups: [], totalMinor: 0, overlaps: false });
  });
  it("keeps six months in order, empty ones included", () => {
    const months = monthlySpending([spend({}), spend({ date: "2026-10-31", amountMinor: 50 })], "2026-12-24");
    expect(months.map((m) => [m.month.slice(0, 7), m.amountMinor])).toEqual([["2026-07", 0], ["2026-08", 0], ["2026-09", 0], ["2026-10", 50], ["2026-11", 0], ["2026-12", 100]]);
  });
  it("draws slices round the whole circle and never loses a thin one", () => {
    const s = pieSlices([999, 1]);
    expect(s[1].start).toBeCloseTo(99.9);
    expect(s[1].length).toBeGreaterThan(0);
    expect(pieSlices([5])).toEqual([{ start: 0, length: 100 }]);
    expect(pieSlices([0, 0]).every((x) => x.length === 0)).toBe(true);
  });
});
