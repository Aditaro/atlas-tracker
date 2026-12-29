import { describe, expect, it } from "vitest";
import { doneList, doneSentence, inHours, moodSplit, periodFor, tally, type DoneCounts } from "./overview";

describe("overview", () => {
  it("builds week and month periods with neighbours", () => {
    expect(periodFor("week", "2026-12-17")).toMatchObject({ from: "2026-12-14", to: "2026-12-20", prev: "2026-12-10", next: "2026-12-24" });
    expect(periodFor("day", "2026-01-01")).toMatchObject({ from: "2026-01-01", to: "2026-01-01", prev: "2025-12-31", next: "2026-01-02" });
    expect(periodFor("year", "2024-02-29")).toMatchObject({ from: "2024-01-01", to: "2024-12-31", prev: "2023-01-01", next: "2025-01-01" });
    expect(periodFor("month", "2026-12-17")).toMatchObject({ from: "2026-12-01", to: "2026-12-31", prev: "2026-11-01", next: "2027-01-01" });
  });
  it("says what was done and leaves out what wasn't", () => {
    const none: DoneCounts = { goals: 0, projects: 0, challenges: 0, habits: 0, challengeDays: 0, tasks: 0, workouts: 0, records: 0, focus: 0, meditation: 0, hobbies: 0, problems: 0, food: 0, notes: 0, media: 0, photos: 0, voice: 0, ideas: 0, kept: 0 };
    expect(doneList(none)).toEqual([]);
    expect(doneList({ ...none, tasks: 1, habits: 1200, focus: 80 }).map((d) => d.value)).toEqual(["1,200", "1", "1 h 20 min"]);
    expect(doneSentence(none)).toBeNull();
    expect(doneSentence({ ...none, workouts: 1 })).toBe("You worked out once.");
    expect(doneSentence({ ...none, goals: 1, habits: 1200, tasks: 1, notes: 4 })).toBe("You reached a goal, ticked off 1,200 habits and finished a task.");
    expect([inHours(45), inHours(60)]).toEqual(["45 min", "1 h"]);
  });
  it("compares mood with and without an activity, only with enough days", () => {
    const mood = new Map([["d1", 5], ["d2", 4], ["d3", 5], ["d4", 2], ["d5", 3], ["d6", 2]]);
    expect(moodSplit(mood, new Set(["d1", "d2", "d3"]))).toEqual({ withAvg: 4.7, withoutAvg: 2.3, withDays: 3, withoutDays: 3 });
    expect(moodSplit(mood, new Set(["d1", "d2"]))).toBeNull();
    expect(moodSplit(new Map(), new Set())).toBeNull();
  });
  it("tallies case-insensitively and ignores blanks", () => {
    expect(tally(["Stress", "stress", null, " ", "Boredom"])).toEqual([{ key: "stress", count: 2 }, { key: "boredom", count: 1 }]);
  });
});
