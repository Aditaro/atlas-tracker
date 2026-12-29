import { describe, expect, it } from "vitest";
import { homeParts, homeSaved, homeSchema } from "./home-parts";

describe("what Home shows", () => {
  it("starts with everything it has always had, and offers the rest", () => {
    const { on, off } = homeParts([]);
    expect(on).toEqual(["opponent", "habits", "challenges", "tasks", "schedule", "focus", "log", "money", "projects", "goals", "glance", "timeline"]);
    expect(off).toEqual(["food", "body", "measures", "coming", "watching"]);
  });
  it("keeps your order and what you took off, there and back", () => {
    const mine = ["money", "food", "habits"] as const;
    expect(homeParts(homeSaved(mine)).on).toEqual(mine);
    expect(homeParts(homeSaved([])).on).toEqual([]); // an empty Home is a choice too
  });
  it("shows a part your list has never heard of, and forgets one that is gone", () => {
    const { on } = homeParts(["money", "-habits", "horoscope", "money"]);
    expect(on.slice(0, 2)).toEqual(["money", "opponent"]);
    expect(on).not.toContain("habits");
    expect(on.filter((k) => k === "money")).toHaveLength(1);
  });
  it("saves only parts there are", () => {
    expect(homeSchema.safeParse({ parts: ["money", "-habits"] }).success).toBe(true);
    for (const bad of ["horoscope", "--money", "toString"]) expect(homeSchema.safeParse({ parts: [bad] }).success).toBe(false);
  });
});
