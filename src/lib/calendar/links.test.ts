import { describe, expect, it } from "vitest";
import { hrefForItem, SOURCE_NOUNS, type CalendarSource } from "./links";

describe("hrefForItem", () => {
  it("links every source to its owning module", () => {
    const expected: Record<CalendarSource, string> = {
      event: "/calendar/item-1",
      task: "/tasks/item-1",
      habit_log: "/habits/parent-1",
      transaction: "/finance/item-1",
      workout: "/fitness/item-1",
      note: "/notes",
      challenge_day: "/challenges",
      metric_point: "/fitness/body",
      food_entry: "/food/log",
      study_session: "/study/item-1",
    };

    for (const [source, href] of Object.entries(expected) as [CalendarSource, string][]) {
      expect(hrefForItem(source, "item-1", "parent-1")).toBe(href);
    }
  });

  it("falls back to the habit list without a parent", () => {
    expect(hrefForItem("habit_log", "log-1", null)).toBe("/habits");
    expect(hrefForItem("habit_log", "log-1", "")).toBe("/habits");
  });
});

describe("SOURCE_NOUNS", () => {
  it("has a display noun for every source", () => {
    expect(SOURCE_NOUNS).toEqual({
      event: "Event",
      task: "Task",
      habit_log: "Habit",
      transaction: "Money",
      workout: "Workout",
      note: "Note",
      challenge_day: "Challenge",
      metric_point: "Measurement",
      food_entry: "Food",
      study_session: "Focus",
    });
  });
});
