import { describe, expect, it } from "vitest";
import { leftOf, movePart, nextUp, partOrder, quickSettingsSchema } from "./quick-shared";

describe("the plus sheet's layout", () => {
  it("keeps your order, drops what it doesn't know and adds what is missing", () => {
    const order = partOrder(["money", "capture", "habits", "money"]);
    expect(order.slice(0, 3)).toEqual(["money", "habits", "challenges"]);
    expect(order).toHaveLength(7);
  });
  it("moves a part past the next one on screen, not past a hidden one", () => {
    const order = partOrder([]);
    expect(movePart(order, "habits", 1, ["habits", "money"]).indexOf("habits")).toBe(order.indexOf("money"));
    expect(movePart(order, "habits", -1, ["habits", "money"])).toEqual(order);
  });
  it("takes any part of the settings and nothing made up", () => {
    expect(quickSettingsSchema.safeParse({ links: ["fitness"] }).success).toBe(true);
    expect(quickSettingsSchema.safeParse({ links: ["https://example.com"] }).success).toBe(false);
    expect(quickSettingsSchema.safeParse({ order: ["nope"] }).success).toBe(false);
  });
});

describe("next up", () => {
  const TODAY = "2026-12-29", ID = "new";
  const habit = (id: string, currentStreak = 0, more = {}) => ({ id, name: id, cue: null, progress: 0, targetValue: 1, currentStreak, longestStreak: currentStreak, streakUnit: "day" as const, unit: null, value: 0, resting: false, due: true, ...more });
  const base = { today: TODAY, now: "19:00", currency: "INR", times: {}, repeat: null, hidden: [], habits: [], tasks: [], measures: [], regular: [] };
  const next = (more: object) => nextUp({ ...base, ...more }, ID);
  const said = (more: object) => next(more).map((n) => [n.title, n.why]);

  it("puts what its time has come for first, then the longest streaks, then the rest", () => {
    const habits = [habit("plain"), habit("read", 5), habit("sit", 120), habit("pills"), habit("walk", 9)];
    expect(said({ habits, times: { pills: { at: "18:30", reminder: true }, walk: { at: "18:00", reminder: false } } })).toEqual([["walk", "9 day streak"], ["pills", "Reminder at 6:30 PM"], ["sit", "120 day streak"]]);
    // Hours away is no reason yet.
    expect(said({ now: "07:00", habits, times: { pills: { at: "18:30", reminder: true } } })[0]).toEqual(["sit", "120 day streak"]);
    expect(said({ habits: [habit("plain")], times: { plain: { at: "18:00", reminder: false } } })).toEqual([["plain", "Usually by 6:00 PM"]]);
  });
  it("leaves out what is done, resting, not for today or hidden", () => {
    expect(next({ habits: [habit("a", 3, { progress: 1 }), habit("b", 3, { resting: true }), habit("c", 3, { due: false }), habit("d", 3)], hidden: ["habit:d", "tasks"], tasks: [{ id: "t", title: "Post it", scheduledFor: TODAY, priority: "none" }] })).toEqual([]);
  });
  it("offers tasks, money that is due and measures you asked to be reminded of", () => {
    const found = next({
      tasks: [{ id: "t", title: "Post it", scheduledFor: "2026-12-26", priority: "none" }], regular: [{ id: "r", name: "Rent", kind: "bill", amountMinor: 1_500_000, inDays: 0, dueOn: TODAY }, { id: "s", name: "Later", kind: "bill", amountMinor: 1, inDays: 3, dueOn: "2027-01-01" }],
      measures: [{ id: "w", name: "Weight", value: null }, { id: "x", name: "Not asked", value: null }], times: { w: { at: "08:00", reminder: true } },
    });
    expect(found.map((n) => [n.title, n.why, n.button])).toEqual([["Weight", "Reminder at 8:00 AM", "Fill in"], ["Rent, ₹15,000", "Due today", "Mark paid"], ["Post it", "Late, was for 26 Dec", "Done"]]);
    expect(found[0]).toMatchObject({ fill: "Weight " });
    expect(found[2]).toMatchObject({ save: { url: "/api/tasks/t/complete" }, undo: { url: "/api/tasks/t/complete?undo=1" } });
  });
  it("keeps the last place for something you buy all the time", () => {
    const repeat = { payee: "Chai", categoryId: null, accountId: "a", amountMinor: 2000, times: 6 }, habits = [habit("a", 4), habit("b", 3), habit("c", 2)];
    const found = next({ habits, repeat });
    expect(found.map((n) => n.title)).toEqual(["a", "b", "Chai, ₹20"]);
    expect(found[2]).toMatchObject({ why: "Same as last time, 6 in a month", save: { body: { id: ID, kind: "expense", payee: "Chai", amountMinor: 2000, accountId: "a", date: TODAY } } });
    expect(next({ habits, repeat, hidden: ["money"] })).toHaveLength(3);
  });
  it("puts a measured habit back to what it was", () => {
    expect(next({ habits: [habit("read", 0, { targetValue: 10, value: 4, progress: 0.4 })] })[0]).toMatchObject({ button: "All 10", save: { body: { value: 10 } }, undo: { body: { value: 4 } } });
  });
  it("says what is left", () => {
    expect([leftOf(2, 6), leftOf(0, 6)]).toEqual(["2 of 6 left", "All done"]);
  });
});
