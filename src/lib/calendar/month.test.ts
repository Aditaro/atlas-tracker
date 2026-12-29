import { describe, expect, it } from "vitest";

import {
  byDate,
  formatValue,
  gridRange,
  marksOf,
  partsOf,
  weekdayInitials,
} from "./month";
import { FAMILY_ORDER } from "@/config/modules";

import type { CalendarEntry } from "@/lib/queries/calendar";
import type { PlannedItem } from "@/lib/queries/planned";

describe("gridRange", () => {
  it("covers the padding days, not just the month", () => {
    // Loading the month alone leaves the leading cells empty, and an empty
    // cell reads as "nothing happened" rather than "not loaded".
    expect(gridRange("2026-09-15")).toEqual({
      from: "2026-08-31",
      to: "2026-10-04",
    });
  });
});

describe("byDate", () => {
  it("keys items by day, preserving order within a day", () => {
    const map = byDate([
      { date: "2026-09-01", id: "a" },
      { date: "2026-09-02", id: "b" },
      { date: "2026-09-01", id: "c" },
    ]);
    expect(map.get("2026-09-01")!.map((i) => i.id)).toEqual(["a", "c"]);
    expect(map.get("2026-09-03")).toBeUndefined();
  });

  it("is empty for no items", () => {
    expect(byDate([]).size).toBe(0);
  });
});

describe("a day", () => {
  const entry = (source: string, sourceId: string, family: string, parentId: string | null = null) => ({ date: "2026-09-01", source, sourceId, parentId, family }) as unknown as CalendarEntry;
  const planned = (key: string, family: string, state: string, time: string | null = null, part = "plan") => ({ date: "2026-09-01", key, family, state, time, part }) as unknown as PlannedItem;
  it("says each thing once, by the clock and then what's left to do", () => {
    const day = partsOf("2026-09-01", [entry("event", "e", "life"), entry("habit_log", "log", "habits", "read"), entry("transaction", "t", "money")],
      [planned("habit:read", "habits", "done"), planned("task:x", "tasks", "open"), planned("workout:y", "body", "open", "07:00"), planned("birthday:z", "life", "open", null, "event")]);
    expect(day.plan.map((p) => p.key)).toEqual(["workout:y", "task:x", "habit:read"]);
    expect([day.events, day.others, day.birthdays].map((list) => list.length)).toEqual([1, 1, 1]); // the habit's tick isn't there again
  });
  it("is marked in the fixed order of areas, and by a habit only once it's done", () => {
    const day = partsOf("2026-09-01", [entry("transaction", "t", "money"), entry("workout", "w", "body"), entry("transaction", "u", "money")], [planned("habit:read", "habits", "open")]);
    expect(marksOf(day)).toEqual(["body", "money"]);
    expect(marksOf(partsOf("2026-09-01", [], [planned("habit:read", "habits", "done")]))).toEqual(["habits"]);
  });
});

describe("formatValue", () => {
  it("drops the trailing zeros the numeric columns add", () => {
    /*
     * The view casts numeric to text, so a body weight arrives as "79.0000".
     * Nobody wrote that down — it is the column's scale, and printed as-is it
     * makes every row look like an instrument reading.
     */
    expect(formatValue("79.0000")).toBe("79");
    expect(formatValue("2.000")).toBe("2");
    expect(formatValue("10.000")).toBe("10");
  });

  it("keeps the digits that carry information", () => {
    expect(formatValue("79.5000")).toBe("79.5");
    expect(formatValue("0.25")).toBe("0.25");
    expect(formatValue("1.05")).toBe("1.05");
    expect(formatValue("-3.500")).toBe("-3.5");
  });

  it("leaves the unit that follows the number alone", () => {
    expect(formatValue("215.00 g")).toBe("215 g");
    expect(formatValue("1.00 cup")).toBe("1 cup");
    expect(formatValue("0.50 piece")).toBe("0.5 piece");
  });

  it("passes through anything that is not a number", () => {
    expect(formatValue("done")).toBe("done");
    expect(formatValue("")).toBe("");
  });
});
