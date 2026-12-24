import { describe, expect, it } from "vitest";
import { habitVitality } from "./vitality";

const day = (date: string, status: "completed" | "missed" | "future") => ({ date, status, value: status === "completed" ? 1 : 0, scheduled: status !== "future" });

describe("habitVitality", () => {
  it("uses completed scheduled days and leaves today alone", () => {
    expect(habitVitality([[day("2026-09-06", "completed"), day("2026-09-07", "missed"), day("2026-09-08", "missed")]], "2026-09-08")).toMatchObject({ score: 50, completed: 1, scheduled: 2, label: "steady" });
  });

  it("has no score before there has been a scheduled day", () => {
    expect(habitVitality([[day("2026-09-08", "future")]], "2026-09-08")).toBeNull();
  });
});
