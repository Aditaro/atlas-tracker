import { describe, expect, it } from "vitest";
import { daysText, hhmmNow, reminderInputSchema, timeReached } from "./reminders";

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
});
