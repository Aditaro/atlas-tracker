import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek } from "@/lib/dates";
import { habitFinding } from "@/lib/habit-finding";
import { computeStreaks, type DayCell } from "@/lib/streaks";

/** `weeks` whole weeks from a Monday, kept on the days `keep` says. */
const run = (weeks: number, keep: (weekday: number, week: number) => boolean): DayCell[] =>
  Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addDays("2026-09-07", i), done = keep(dayOfWeek(date), Math.floor(i / 7));
    return { date, status: done ? "completed" : "missed", value: done ? 1 : 0, scheduled: true };
  });
const find = (days: DayCell[], anyDay = false) => habitFinding(days, { anyDay, completed: days.filter((d) => d.status === "completed").length, scheduled: days.length }).says;

describe("habitFinding", () => {
  it("names a weekday only when it stands out", () => {
    const found = habitFinding(run(8, (w, week) => w === 4 || week % 2 === 0), { anyDay: false, completed: 0, scheduled: 1 });
    expect(found).toEqual({ says: "You keep this one most on Thursdays", because: "8 of 8 Thursdays in 8 weeks, and 51% of other days" });
  });
  it("says how often you kept it when no day does", () => {
    expect(find(run(8, () => true))).toBe("Kept 56 of the 56 times it was due");
    expect(find(run(8, (w) => w === 4 || w === 2))).toMatch(/^Kept/); // a tie
  });
  it("needs weeks of it, and a week before it says anything", () => {
    expect(find(run(4, (w) => w === 4))).toMatch(/^Kept 4 of/);
    expect(find(run(1, () => true).slice(0, 6))).toBe("Just getting started");
  });
  it("never counts today against you", () => {
    const days = run(5, (w) => w !== 0); // the last day is a Sunday, still open
    days[34] = { ...days[34], status: "pending" };
    expect(find(days)).toMatch(/^Kept/);
  });
  it("counts every day as a chance when the habit has none of its own", () => {
    const logs = run(6, (w) => w === 4 || w === 1).filter((d) => d.value).map((d) => ({ date: d.date })).filter((d, i) => i !== 0);
    const { days } = computeStreaks({ kind: "times_per_week", timesPerWeek: 1 }, logs, { today: "2026-10-18", startDate: "2026-09-07", from: "2026-09-07" });
    expect(find(days, true)).toBe("You keep this one most on Thursdays");
  });
});
