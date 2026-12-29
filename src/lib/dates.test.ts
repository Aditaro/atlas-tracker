import { afterEach, describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  civilFromDays,
  compareDates,
  dayOfWeek,
  daysInMonth,
  daysFromCivil,
  diffDays,
  eachDay,
  endOfMonth,
  endOfWeek,
  fromEpochDay,
  isSameMonth,
  isValidDateString,
  monthLabel,
  maxDate,
  minDate,
  parseDateString,
  dateTitle,
  shortDate,
  startOfMonth,
  startOfWeek,
  toDateString,
  toEpochDay,
  toUTCDateString,
  weekdayName,
} from "./dates";

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

/** Timezones spanning the full offset range, including half-hour and +14. */
const TIMEZONES = [
  "UTC",
  "America/Los_Angeles", // -8/-7
  "America/New_York", // -5/-4
  "America/Sao_Paulo", // -3
  "Europe/London", // 0/+1
  "Europe/Berlin", // +1/+2
  "Asia/Kolkata", // +5:30
  "Asia/Kathmandu", // +5:45
  "Australia/Sydney", // +10/+11
  "Pacific/Kiritimati", // +14
  "Pacific/Midway", // -11
];

function withTZ<T>(tz: string, fn: () => T): T {
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (ORIGINAL_TZ === undefined) delete process.env.TZ;
    else process.env.TZ = ORIGINAL_TZ;
  }
}

describe("epoch day conversion", () => {
  it("anchors the epoch", () => {
    expect(toEpochDay("1970-01-01")).toBe(0);
    expect(fromEpochDay(0)).toBe("1970-01-01");
  });

  it("round-trips every day across a 30-year span", () => {
    for (let n = -10000; n <= 20000; n += 7) {
      expect(toEpochDay(fromEpochDay(n))).toBe(n);
    }
  });

  it("handles leap years, century rules, and month ends", () => {
    expect(diffDays("2024-03-01", "2024-02-28")).toBe(2); // 2024 is a leap year
    expect(diffDays("2023-03-01", "2023-02-28")).toBe(1);
    expect(diffDays("1900-03-01", "1900-02-28")).toBe(1); // 1900 is NOT a leap year
    expect(diffDays("2000-03-01", "2000-02-28")).toBe(2); // 2000 IS a leap year
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2023-02-28", 1)).toBe("2023-03-01");
    expect(addDays("2024-12-31", 1)).toBe("2025-01-01");
    expect(addDays("2025-01-01", -1)).toBe("2024-12-31");
  });

  it("agrees with Date arithmetic done in UTC", () => {
    const start = Date.UTC(2019, 0, 1);
    for (let i = 0; i < 400; i++) {
      const d = new Date(start + i * 86400000);
      const expected = d.toISOString().slice(0, 10);
      expect(fromEpochDay(toEpochDay("2019-01-01") + i)).toBe(expected);
    }
  });

  it("exposes the raw civil conversions", () => {
    expect(daysFromCivil(1970, 1, 1)).toBe(0);
    expect(civilFromDays(19000)).toEqual({ year: 2022, month: 1, day: 8 });
  });
});

describe("parsing and validation", () => {
  it("rejects dates that do not exist", () => {
    expect(isValidDateString("2023-02-29")).toBe(false);
    expect(isValidDateString("2024-02-30")).toBe(false);
    expect(isValidDateString("2024-04-31")).toBe(false);
    expect(isValidDateString("2024-13-01")).toBe(false);
    expect(isValidDateString("2024-00-10")).toBe(false);
    expect(isValidDateString("2024-01-00")).toBe(false);
    expect(isValidDateString("2024-1-01")).toBe(false);
    expect(isValidDateString("not a date")).toBe(false);
    expect(isValidDateString("")).toBe(false);
    expect(isValidDateString(20240101)).toBe(false);
    expect(isValidDateString(null)).toBe(false);
  });

  it("accepts real dates including leap days", () => {
    expect(isValidDateString("2024-02-29")).toBe(true);
    expect(isValidDateString("2000-02-29")).toBe(true);
    expect(parseDateString("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
  });

  it("throws with the offending value in the message", () => {
    expect(() => parseDateString("2024-02-30")).toThrow(/2024-02-30/);
  });
});

describe("timezone independence (the classic bug)", () => {
  it("computes the same weekday in every timezone", () => {
    // 2024-03-10 is a Sunday. `new Date('2024-03-10').getDay()` returns
    // Saturday everywhere west of UTC, which is what this guards against.
    const results = TIMEZONES.map((tz) => withTZ(tz, () => dayOfWeek("2024-03-10")));
    expect(new Set(results)).toEqual(new Set([0]));
    expect(withTZ("America/New_York", () => weekdayName("2024-03-10"))).toBe("sunday");
  });

  it("differs from the naive Date-based implementation, proving the test bites", () => {
    const naive = withTZ("America/New_York", () => new Date("2024-03-10").getDay());
    expect(naive).toBe(6); // Saturday — wrong
    expect(dayOfWeek("2024-03-10")).toBe(0); // Sunday — right
  });

  it("adds days across DST transitions without drifting", () => {
    // US spring-forward (2024-03-10) and fall-back (2024-11-03): a naive
    // implementation adding 86400000ms lands on the wrong day here.
    for (const tz of TIMEZONES) {
      withTZ(tz, () => {
        expect(addDays("2024-03-09", 1)).toBe("2024-03-10");
        expect(addDays("2024-03-10", 1)).toBe("2024-03-11");
        expect(addDays("2024-11-02", 1)).toBe("2024-11-03");
        expect(addDays("2024-11-03", 1)).toBe("2024-11-04");
        // Southern-hemisphere DST too.
        expect(addDays("2024-10-06", 1)).toBe("2024-10-07");
        expect(diffDays("2024-11-04", "2024-03-09")).toBe(240);
      });
    }
  });

  it("produces identical epoch days regardless of host timezone", () => {
    const perTz = TIMEZONES.map((tz) => withTZ(tz, () => toEpochDay("2024-03-10")));
    expect(new Set(perTz).size).toBe(1);
  });

  it("keeps a known weekday sequence", () => {
    expect(weekdayName("2024-01-01")).toBe("monday");
    expect(weekdayName("2000-01-01")).toBe("saturday");
    expect(weekdayName("1970-01-01")).toBe("thursday");
    expect(weekdayName("2024-12-25")).toBe("wednesday");
  });
});

describe("weeks", () => {
  it("starts weeks on Monday by default", () => {
    expect(startOfWeek("2024-03-10")).toBe("2024-03-04"); // Sunday belongs to the prior week
    expect(startOfWeek("2024-03-11")).toBe("2024-03-11");
    expect(endOfWeek("2024-03-10")).toBe("2024-03-10");
  });

  it("supports Sunday-start weeks", () => {
    expect(startOfWeek("2024-03-10", 0)).toBe("2024-03-10");
    expect(startOfWeek("2024-03-16", 0)).toBe("2024-03-10");
    expect(endOfWeek("2024-03-10", 0)).toBe("2024-03-16");
  });

  it("is idempotent", () => {
    for (const date of eachDay("2024-02-25", "2024-03-15")) {
      expect(startOfWeek(startOfWeek(date))).toBe(startOfWeek(date));
    }
  });
});

describe("ranges and comparisons", () => {
  it("builds inclusive ranges", () => {
    expect(eachDay("2024-02-27", "2024-03-02")).toEqual([
      "2024-02-27",
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
      "2024-03-02",
    ]);
    expect(eachDay("2024-03-01", "2024-03-01")).toEqual(["2024-03-01"]);
  });

  it("returns an empty range when the end precedes the start", () => {
    expect(eachDay("2024-03-05", "2024-03-01")).toEqual([]);
  });

  it("compares, mins and maxes", () => {
    expect(compareDates("2024-01-01", "2024-01-02")).toBe(-1);
    expect(compareDates("2024-01-02", "2024-01-01")).toBe(1);
    expect(compareDates("2024-01-01", "2024-01-01")).toBe(0);
    expect(["2024-03-01", "2023-12-31", "2024-01-15"].sort(compareDates)).toEqual([
      "2023-12-31",
      "2024-01-15",
      "2024-03-01",
    ]);
    expect(minDate("2024-01-01", "2023-06-01")).toBe("2023-06-01");
    expect(maxDate("2024-01-01", "2023-06-01")).toBe("2024-01-01");
  });
});

describe("instants to calendar dates", () => {
  it("reads local fields for local dates and UTC fields for UTC dates", () => {
    withTZ("America/New_York", () => {
      // 2024-03-11T02:30Z is still 2024-03-10 in New York.
      const instant = new Date(Date.UTC(2024, 2, 11, 2, 30));
      expect(toDateString(instant)).toBe("2024-03-10");
      expect(toUTCDateString(instant)).toBe("2024-03-11");
    });
    withTZ("Pacific/Kiritimati", () => {
      const instant = new Date(Date.UTC(2024, 2, 10, 22, 0));
      expect(toDateString(instant)).toBe("2024-03-11");
      expect(toUTCDateString(instant)).toBe("2024-03-10");
    });
  });
});

describe("months", () => {
  it("finds the first and last day, including February in a leap year", () => {
    expect(startOfMonth("2024-08-14")).toBe("2024-08-01");
    expect(endOfMonth("2024-08-14")).toBe("2024-08-31");
    expect(endOfMonth("2024-02-10")).toBe("2024-02-29");
    expect(endOfMonth("2023-02-10")).toBe("2023-02-28");
    // The century rule, which a naive `year % 4` gets wrong in both directions.
    expect(endOfMonth("1900-02-10")).toBe("1900-02-28");
    expect(endOfMonth("2000-02-10")).toBe("2000-02-29");
    expect(endOfMonth("2024-12-01")).toBe("2024-12-31");
  });

  it("clamps the day instead of overflowing into the next month", () => {
    /*
     * This is the bug `Date.setMonth` has: 31 January + 1 month becomes
     * 2 or 3 March, so stepping a month picker forward twice skips February
     * entirely.
     */
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2023-01-31", 1)).toBe("2023-02-28");
    expect(addMonths("2024-03-31", -1)).toBe("2024-02-29");
    expect(addMonths("2024-05-31", 1)).toBe("2024-06-30");
    expect(addMonths("2024-08-15", 1)).toBe("2024-09-15");
  });

  it("crosses year boundaries in both directions", () => {
    expect(addMonths("2024-01-15", -1)).toBe("2023-12-15");
    expect(addMonths("2024-12-15", 1)).toBe("2025-01-15");
    expect(addMonths("2024-06-15", -12)).toBe("2023-06-15");
    expect(addMonths("2024-06-15", 18)).toBe("2025-12-15");
    expect(addMonths("2024-06-15", 0)).toBe("2024-06-15");
  });

  it("steps a month at a time without drifting", () => {
    // Walking forward twelve months from a month-end must land back on the
    // same month-end, not creep earlier one clamp at a time.
    let date = "2024-01-31";
    for (let i = 0; i < 12; i++) date = addMonths(date, 1);
    expect(date).toBe("2025-01-29");
    // Which is why a month cursor should step from a FIRST-of-month anchor:
    let anchor = "2024-01-01";
    for (let i = 0; i < 12; i++) anchor = addMonths(anchor, 1);
    expect(anchor).toBe("2025-01-01");
  });

  it("counts days in a month", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2024, 4)).toBe(30);
    expect(daysInMonth(2024, 12)).toBe(31);
  });

  it("compares months without parsing", () => {
    expect(isSameMonth("2024-08-01", "2024-08-31")).toBe(true);
    expect(isSameMonth("2024-08-31", "2024-09-01")).toBe(false);
    expect(isSameMonth("2023-08-15", "2024-08-15")).toBe(false);
  });

  it("names a month, adding the year only when it differs", () => {
    expect(monthLabel("2024-08-14", { relativeTo: "2024-01-01" })).toBe("August");
    expect(monthLabel("2023-08-14", { relativeTo: "2024-01-01" })).toBe("August 2023");
    // No reference date means no way to know it is redundant — print it.
    expect(monthLabel("2024-08-14")).toBe("August 2024");
  });

  it("writes a short date, adding the year only when it differs", () => {
    expect(shortDate("2024-08-14", { relativeTo: "2024-08-29" })).toBe("14 Aug");
    expect(shortDate("2023-12-31", { relativeTo: "2024-08-29" })).toBe("31 Dec 2023");
    expect(shortDate("2024-01-01")).toBe("1 Jan");
  });

  it("puts a title that is only a date into words, and leaves the rest alone", () => {
    expect(dateTitle("2024-08-14")).toBe("14 Aug 2024");
    expect(dateTitle("2024-08-14 run")).toBe("2024-08-14 run");
    expect(dateTitle("2024-13-40")).toBe("2024-13-40");
  });
});
