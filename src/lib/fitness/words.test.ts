import { describe, expect, it } from "vitest";
import { heaviestWeek, routineWords } from "@/lib/fitness/words";

describe("routineWords", () => {
  it("names the exercises without their sets or your notes", () => {
    expect(routineWords("Bench press 3x6 60kg, 1x5 60kg\nFelt strong\nDips 3x8")).toBe("Bench press and Dips");
    expect(routineWords("Squat (each side, rest 90 s) 3x8")).toBe("Squat");
  });
  it("counts what doesn't fit, and always names one", () => {
    expect(routineWords("Barbell Bench Press 3x8\nIncline Dumbbell Press 3x8\nDips 3x8")).toBe("Barbell Bench Press and 2 more");
    expect(routineWords(`${"Long ".repeat(12)}row 3x8\nDips 3x8`)).toMatch(/row and 1 more$/);
  });
  it("falls back to your own words, or nothing", () => {
    expect(routineWords("Easy run by the river")).toBe("Easy run by the river");
    expect(routineWords("")).toBe("");
  });
});

describe("heaviestWeek", () => {
  const weeks = (...kg: number[]) => kg.map((volumeKg) => ({ volumeKg }));
  it("says when the heaviest one was", () => {
    expect(heaviestWeek(weeks(100, 300, 200))).toBe("Your heaviest week was last week");
    expect(heaviestWeek(weeks(300, 0, 0, 200))).toBe("Your heaviest week was 3 weeks ago");
    expect(heaviestWeek(weeks(100, 200))).toBe("This is your heaviest week in 2");
  });
  it("has nothing to compare at the start", () => {
    expect(heaviestWeek(weeks(0, 0))).toBeNull();
    expect(heaviestWeek(weeks(0, 50))).toBe("One week of lifting in the last 2 weeks");
  });
});
