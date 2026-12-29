import { describe, expect, it } from "vitest";
import { clock, daysText, hhmmNow, nextDay, nextTexts, nextUp, planCovers, timeReached, whenText, type PlanItem } from "./reminders";
import { reminderInputSchema, reminderPatchSchema } from "./reminder-schemas";

const id = "0194f0b2-7c1a-7b3e-9d52-3f8a1c2e4b60";

describe("reminders", () => {
  it("reads the clock in the user's timezone, with a UTC fallback", () => {
    const at = new Date("2026-12-18T20:00:00Z");
    expect(hhmmNow("Asia/Kolkata", at)).toBe("01:30");
    expect(hhmmNow("Not/AZone", at)).toBe("20:00");
  });
  it("is due once the time has been reached", () => {
    expect(timeReached("09:00", "08:59")).toBe(false);
    expect(timeReached("09:00", "09:00")).toBe(true);
    expect(timeReached("09:00", "23:10")).toBe(true);
  });
  it("requires the right target for each kind", () => {
    const ok = (v: object) => reminderInputSchema.safeParse({ timeOfDay: "07:30", ...v }).success;
    expect(ok({ kind: "daily", title: "Plan the day" })).toBe(true);
    expect(ok({ kind: "daily" })).toBe(false);
    expect(ok({ kind: "daily", title: "x", habitId: id })).toBe(false);
    expect(ok({ kind: "habit", habitId: id })).toBe(true);
    expect(ok({ kind: "habit", taskId: id })).toBe(false);
    expect(ok({ kind: "task", taskId: id })).toBe(true);
    expect(ok({ kind: "task", taskId: id, habitId: id })).toBe(false);
    expect(reminderInputSchema.safeParse({ kind: "daily", title: "x", timeOfDay: "24:00" }).success).toBe(false);
    expect(ok({ kind: "goal", goalId: id })).toBe(true);
    expect(ok({ kind: "goal", challengeId: id })).toBe(false);
    expect(ok({ kind: "measure", seriesId: id, hobbyId: id })).toBe(false);
    expect(ok({ kind: "streak", goalId: id })).toBe(false);
  });
  it("keeps the days picked, and calls all seven every day", () => {
    const days = (weekdays: number[]) => reminderInputSchema.safeParse({ kind: "goal", goalId: id, timeOfDay: "18:00", weekdays });
    expect(days([5, 1, 3, 1]).data?.weekdays).toEqual([1, 3, 5]);
    expect(days([0, 1, 2, 3, 4, 5, 6]).data?.weekdays).toBeUndefined();
    expect(days([]).success).toBe(false);
    expect(days([7]).success).toBe(false);
    expect(daysText([0, 1, 3])).toBe("Mon, Wed, Sun");
    expect(daysText(null)).toBe("Every day");
  });
  it("can change the days of one that exists, back to every day too", () => {
    expect(reminderPatchSchema.safeParse({ weekdays: [3, 1] }).data).toEqual({ weekdays: [1, 3] });
    expect(reminderPatchSchema.safeParse({ timeOfDay: "07:00", weekdays: [0, 1, 2, 3, 4, 5, 6] }).data).toEqual({ timeOfDay: "07:00", weekdays: null });
    expect(reminderPatchSchema.safeParse({ enabled: false }).data).toEqual({ enabled: false });
    expect(reminderPatchSchema.safeParse({ weekdays: [] }).success).toBe(false);
    expect(reminderPatchSchema.safeParse({}).success).toBe(false);
  });
  it("says what is set in one line", () => {
    expect(["00:05", "11:59", "12:00", "19:00"].map(clock)).toEqual(["12:05 AM", "11:59 AM", "12:00 PM", "7:00 PM"]);
    expect(whenText({ kind: "habit", weekdays: null, timeOfDay: "19:00" })).toBe("Every day at 7:00 PM");
    expect(whenText({ kind: "goal", weekdays: [1, 5], timeOfDay: "07:30" })).toBe("Mon, Fri at 7:30 AM");
    expect(whenText({ kind: "task", weekdays: null, timeOfDay: "07:30" })).toBe("On its day at 7:30 AM");
  });
});

// 2026-12-28 is a Monday.
describe("when a reminder next comes", () => {
  const today = "2026-12-28";
  const item = (more: Partial<PlanItem> = {}): PlanItem => ({ id: "a", time: "19:00", text: "Read", path: "/", ...more });

  it("today if its time is still to come, otherwise the next day", () => {
    expect(nextDay(item(), today, "18:59")).toBe(today);
    expect(nextDay(item(), today, "19:00")).toBe("2026-12-29");
    expect(nextDay(item(), "2026-12-31", "23:00")).toBe("2027-01-01");
    expect(nextDay(item({ time: "00:00" }), today, "00:00")).toBe("2026-12-29");
  });
  it("only on its weekdays", () => {
    expect(nextDay(item({ weekdays: [1] }), today, "08:00")).toBe(today);
    expect(nextDay(item({ weekdays: [1] }), today, "20:00")).toBe("2027-01-04");
    expect(nextDay(item({ weekdays: [0, 3] }), today, "08:00")).toBe("2026-12-30");
  });
  it("not today when it is already done, but again after", () => {
    expect(planCovers(item({ skip: today }), today)).toBe(false);
    expect(nextDay(item({ skip: today }), today, "08:00")).toBe("2026-12-29");
    expect(nextDay(item({ skip: "2026-12-27" }), today, "08:00")).toBe(today);
  });
  it("dated ones stop after their last day", () => {
    expect(nextDay(item({ dates: ["2026-12-30"] }), today, "08:00")).toBe("2026-12-30");
    expect(nextDay(item({ dates: [today] }), today, "20:00")).toBeNull();
  });
  it("keeps its clock time when the clocks change, in both directions", () => {
    // London goes forward at 01:00 UTC on 29 March 2026 and back at 01:00 UTC on 25 October.
    const at = (iso: string) => hhmmNow("Europe/London", new Date(iso));
    expect([at("2026-03-28T18:30:00Z"), at("2026-03-29T17:30:00Z"), at("2026-03-29T18:00:00Z")]).toEqual(["18:30", "18:30", "19:00"]);
    expect(nextDay(item(), "2026-03-29", at("2026-03-29T17:59:00Z"))).toBe("2026-03-29");
    expect(nextDay(item(), "2026-03-29", at("2026-03-29T18:00:00Z"))).toBe("2026-03-30");
    expect(nextDay(item(), "2026-10-25", at("2026-10-25T18:59:00Z"))).toBe("2026-10-25");
    expect(nextDay(item(), "2026-10-25", at("2026-10-25T19:00:00Z"))).toBe("2026-10-26");
  });
  it("takes the soonest of several dates and names the day", () => {
    const items = [item({ id: "bills:2027-01-04", dates: ["2027-01-04"] }), item({ id: "bills:2026-12-29", dates: ["2026-12-29"] }), item({ id: "b" }), item({ id: "c", weekdays: [6] }), item({ id: "gone", dates: ["2026-12-01"] })];
    expect(nextTexts(items, today, "08:00")).toEqual({ bills: "tomorrow", b: "today", c: "2 Jan 2027" });
  });
  it("finds the very next one, by day and then by time", () => {
    const late = item({ id: "late", time: "21:00", text: "Late" }), early = item({ id: "early", time: "07:00", text: "Early" });
    expect(nextUp([late, early], today, "08:00")).toEqual({ text: "Late", when: "Today, 9:00 PM" });
    expect(nextUp([late, early], today, "22:00")).toEqual({ text: "Early", when: "Tomorrow, 7:00 AM" });
    expect(nextUp([], today, "08:00")).toBeNull();
  });
});
