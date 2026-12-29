import { expect, it } from "vitest";
import { doneDays } from "./done";

it("reads each day in words, empty ones too", () => {
  expect(doneDays(["2026-12-01", "2026-12-02"], [{ date: "2026-12-02", kind: "food", n: 1 }, { date: "2026-12-02", kind: "workout", n: 1 }, { date: "2026-12-02", kind: "habit", n: 3 }])).toEqual([
    { date: "2026-12-01", n: 0, what: "Nothing done" },
    { date: "2026-12-02", n: 5, what: "3 habits, 1 workout, food logged" },
  ]);
});
