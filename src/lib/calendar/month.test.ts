import { describe, expect, it } from "vitest";

import {
  byDate,
  formatValue,
  familyCounts,
  gridRange,
  monthGrid,
  weekdayInitials,
} from "./month";
import { FAMILY_ORDER } from "@/config/modules";

describe("monthGrid", () => {
  it("returns whole weeks, Monday first, covering the month", () => {
    // September 2026 starts on a Tuesday and ends on a Wednesday.
    const weeks = monthGrid("2026-09-15");
    expect(weeks[0][0].date).toBe("2026-08-31");
    expect(weeks.at(-1)!.at(-1)!.date).toBe("2026-10-04");
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });

  it("marks the padding days so they can be greyed rather than blanked", () => {
    /*
     * They are shown, not left empty: a blank cell for the 31st of last month
     * is one you can see an entry near and cannot tap, which is worse than a
     * greyed one.
     */
    const weeks = monthGrid("2026-09-15");
    expect(weeks[0][0]).toEqual({ date: "2026-08-31", inMonth: false });
    expect(weeks[0][1]).toEqual({ date: "2026-09-01", inMonth: true });
    expect(weeks.at(-1)!.at(-1)!.inMonth).toBe(false);
  });

  it("handles a month that starts exactly on the week start", () => {
    // June 2026 starts on a Monday — no leading padding at all.
    const weeks = monthGrid("2026-06-10");
    expect(weeks[0][0]).toEqual({ date: "2026-06-01", inMonth: true });
  });

  it("handles February in a leap year", () => {
    const weeks = monthGrid("2024-02-10");
    const dates = weeks.flat().filter((d) => d.inMonth).map((d) => d.date);
    expect(dates).toHaveLength(29);
    expect(dates.at(-1)).toBe("2024-02-29");
  });

  it("gives the same grid for any day in the month", () => {
    expect(monthGrid("2026-09-01")).toEqual(monthGrid("2026-09-30"));
  });
});

describe("weekdayInitials", () => {
  it("starts on Monday by default and Sunday when asked", () => {
    expect(weekdayInitials()).toEqual(["M", "T", "W", "T", "F", "S", "S"]);
    expect(weekdayInitials(0)).toEqual(["S", "M", "T", "W", "T", "F", "S"]);
  });
});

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

describe("familyCounts", () => {
  it("counts per family in the fixed family order", () => {
    /*
     * Fixed order, not order of appearance. A dot that moves position
     * depending on what else happened that day cannot be read down a column.
     */
    const counts = familyCounts(
      [
        { family: "money" as const },
        { family: "body" as const },
        { family: "money" as const },
      ],
      FAMILY_ORDER,
    );
    expect(counts).toEqual([
      { family: "body", count: 1 },
      { family: "money", count: 2 },
    ]);
  });

  it("omits families with nothing rather than showing a zero", () => {
    expect(familyCounts([{ family: "life" as const }], FAMILY_ORDER)).toEqual([
      { family: "life", count: 1 },
    ]);
  });

  it("is empty for an empty day", () => {
    expect(familyCounts([], FAMILY_ORDER)).toEqual([]);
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
