import { describe, expect, it } from "vitest";

import {
  dateStringToUTCDate,
  describeRule,
  expandBetween,
  expandBetweenDates,
  isValidRrule,
  nextInstanceAfterCompletion,
  nextOccurrence,
  nextOccurrenceDate,
} from "./recurrence";

const DAILY = "DTSTART:20240301T090000Z\nRRULE:FREQ=DAILY";
const WEEKLY_MON = "DTSTART:20240304T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO";
const MONTHLY_15TH = "DTSTART:20240115T090000Z\nRRULE:FREQ=MONTHLY;BYMONTHDAY=15";
const MONTHLY_LAST = "DTSTART:20240131T090000Z\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-1";
const EVERY_OTHER_WEEK =
  "DTSTART:20240304T090000Z\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO";

describe("nextOccurrence — daily", () => {
  it("returns the following day", () => {
    expect(nextOccurrenceDate(DAILY, "2024-03-10")).toBe("2024-03-11");
    expect(nextOccurrenceDate(DAILY, "2024-03-11")).toBe("2024-03-12");
  });

  it("is strictly after the reference date, never the same day", () => {
    // Otherwise completing a daily task would immediately re-create it for today.
    const next = nextOccurrenceDate(DAILY, "2024-03-10");
    expect(next).not.toBe("2024-03-10");
  });

  it("skips forward from a reference far in the future", () => {
    expect(nextOccurrenceDate(DAILY, "2025-06-30")).toBe("2025-07-01");
  });

  it("returns the first occurrence when the reference precedes DTSTART", () => {
    expect(nextOccurrenceDate(DAILY, "2024-01-01")).toBe("2024-03-01");
  });
});

describe("nextOccurrence — weekly", () => {
  it("jumps a whole week from the recurring weekday", () => {
    expect(nextOccurrenceDate(WEEKLY_MON, "2024-03-04")).toBe("2024-03-11");
    expect(nextOccurrenceDate(WEEKLY_MON, "2024-03-11")).toBe("2024-03-18");
  });

  it("lands on the next Monday from any mid-week day", () => {
    expect(nextOccurrenceDate(WEEKLY_MON, "2024-03-06")).toBe("2024-03-11");
    expect(nextOccurrenceDate(WEEKLY_MON, "2024-03-10")).toBe("2024-03-11");
  });

  it("honours an interval", () => {
    expect(nextOccurrenceDate(EVERY_OTHER_WEEK, "2024-03-04")).toBe("2024-03-18");
    expect(nextOccurrenceDate(EVERY_OTHER_WEEK, "2024-03-18")).toBe("2024-04-01");
  });

  it("supports several weekdays in one rule", () => {
    const mwf = "DTSTART:20240304T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR";
    expect(nextOccurrenceDate(mwf, "2024-03-04")).toBe("2024-03-06");
    expect(nextOccurrenceDate(mwf, "2024-03-06")).toBe("2024-03-08");
    expect(nextOccurrenceDate(mwf, "2024-03-08")).toBe("2024-03-11");
  });
});

describe("nextOccurrence — monthly", () => {
  it("advances to the same day next month", () => {
    expect(nextOccurrenceDate(MONTHLY_15TH, "2024-01-15")).toBe("2024-02-15");
    expect(nextOccurrenceDate(MONTHLY_15TH, "2024-02-15")).toBe("2024-03-15");
  });

  it("crosses a year boundary", () => {
    expect(nextOccurrenceDate(MONTHLY_15TH, "2024-12-15")).toBe("2025-01-15");
  });

  it("handles the last day of the month, including February", () => {
    expect(nextOccurrenceDate(MONTHLY_LAST, "2024-01-31")).toBe("2024-02-29"); // leap year
    expect(nextOccurrenceDate(MONTHLY_LAST, "2024-02-29")).toBe("2024-03-31");
    expect(nextOccurrenceDate(MONTHLY_LAST, "2024-03-31")).toBe("2024-04-30");
    expect(nextOccurrenceDate(MONTHLY_LAST, "2025-01-31")).toBe("2025-02-28"); // non-leap
  });

  it("skips months that lack the requested day", () => {
    // BYMONTHDAY=31 simply has no February occurrence — it must not slide to
    // March 3rd the way naive month arithmetic does.
    const rule = "DTSTART:20240131T090000Z\nRRULE:FREQ=MONTHLY;BYMONTHDAY=31";
    expect(nextOccurrenceDate(rule, "2024-01-31")).toBe("2024-03-31");
  });

  it("supports nth-weekday rules", () => {
    const secondTuesday = "DTSTART:20240109T090000Z\nRRULE:FREQ=MONTHLY;BYDAY=+2TU";
    expect(nextOccurrenceDate(secondTuesday, "2024-01-09")).toBe("2024-02-13");
    expect(nextOccurrenceDate(secondTuesday, "2024-02-13")).toBe("2024-03-12");
  });
});

describe("exhausted series", () => {
  it("returns null once UNTIL has passed", () => {
    const rule = "DTSTART:20240301T090000Z\nRRULE:FREQ=DAILY;UNTIL=20240310T090000Z";
    expect(nextOccurrenceDate(rule, "2024-03-08")).toBe("2024-03-09");
    expect(nextOccurrenceDate(rule, "2024-03-09")).toBe("2024-03-10");
    expect(nextOccurrence(rule, "2024-03-10")).toBeNull();
    expect(nextOccurrence(rule, "2025-01-01")).toBeNull();
    expect(nextOccurrenceDate(rule, "2024-06-01")).toBeNull();
  });

  it("returns null once COUNT is used up", () => {
    const rule = "DTSTART:20240301T090000Z\nRRULE:FREQ=DAILY;COUNT=3";
    expect(nextOccurrenceDate(rule, "2024-03-01")).toBe("2024-03-02");
    expect(nextOccurrenceDate(rule, "2024-03-02")).toBe("2024-03-03");
    expect(nextOccurrence(rule, "2024-03-03")).toBeNull();
  });

  it("stops materialising further instances after the last one", () => {
    // Walk the whole finite series exactly as the completion flow would.
    const rule = "DTSTART:20240301T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=FR;COUNT=4";
    const materialised: string[] = ["2024-03-01"];
    let cursor: string | null = "2024-03-01";
    for (let i = 0; i < 10 && cursor; i++) {
      cursor = nextInstanceAfterCompletion(rule, cursor);
      if (cursor) materialised.push(cursor);
    }
    expect(materialised).toEqual(["2024-03-01", "2024-03-08", "2024-03-15", "2024-03-22"]);
    expect(cursor).toBeNull();
  });
});

describe("expandBetween", () => {
  it("expands a daily rule inclusively at both ends", () => {
    const dates = expandBetweenDates(DAILY, "2024-03-01", "2024-03-05");
    expect(dates).toEqual([
      "2024-03-01",
      "2024-03-02",
      "2024-03-03",
      "2024-03-04",
      "2024-03-05",
    ]);
  });

  it("expands a weekly rule across a month boundary", () => {
    expect(expandBetweenDates(WEEKLY_MON, "2024-03-25", "2024-04-15")).toEqual([
      "2024-03-25",
      "2024-04-01",
      "2024-04-08",
      "2024-04-15",
    ]);
  });

  it("expands a monthly rule over a year", () => {
    const dates = expandBetweenDates(MONTHLY_15TH, "2024-01-01", "2024-12-31");
    expect(dates).toHaveLength(12);
    expect(dates[0]).toBe("2024-01-15");
    expect(dates[11]).toBe("2024-12-15");
  });

  it("returns an empty list for a window before the series starts", () => {
    expect(expandBetweenDates(DAILY, "2023-01-01", "2023-12-31")).toEqual([]);
  });

  it("returns an empty list for a window after an exhausted series", () => {
    const rule = "DTSTART:20240301T090000Z\nRRULE:FREQ=DAILY;UNTIL=20240310T090000Z";
    expect(expandBetweenDates(rule, "2024-04-01", "2024-04-30")).toEqual([]);
    expect(expandBetweenDates(rule, "2024-03-01", "2024-12-31")).toHaveLength(10);
  });

  it("returns an empty list when the window is inverted", () => {
    expect(expandBetween(DAILY, "2024-03-10", "2024-03-01")).toEqual([]);
  });

  it("uses instant semantics for Date objects and whole-day semantics for strings", () => {
    // The rule fires at 09:00. A Date window ending at midnight on the 3rd
    // therefore excludes that day; the equivalent date-string window includes it.
    const byInstant = expandBetween(
      DAILY,
      dateStringToUTCDate("2024-03-01"),
      dateStringToUTCDate("2024-03-03"),
    );
    expect(byInstant).toHaveLength(2);
    expect(byInstant[0]).toBeInstanceOf(Date);
    expect(expandBetweenDates(DAILY, "2024-03-01", "2024-03-03")).toHaveLength(3);
  });
});

describe("timezone handling", () => {
  const TIMEZONES = ["UTC", "America/Los_Angeles", "Pacific/Kiritimati", "Asia/Kolkata"];
  const ORIGINAL_TZ = process.env.TZ;

  it("resolves to the same calendar day in every host timezone", () => {
    try {
      const results = TIMEZONES.map((tz) => {
        process.env.TZ = tz;
        return nextOccurrenceDate(MONTHLY_15TH, "2024-02-15");
      });
      expect(new Set(results)).toEqual(new Set(["2024-03-15"]));
    } finally {
      if (ORIGINAL_TZ === undefined) delete process.env.TZ;
      else process.env.TZ = ORIGINAL_TZ;
    }
  });
});

describe("rules without DTSTART", () => {
  it("anchors on the reference date, deterministically", () => {
    // No DTSTART: rrule would otherwise anchor on `new Date()`, making the
    // result depend on when the test runs.
    expect(nextOccurrenceDate("FREQ=DAILY", "2024-03-10")).toBe("2024-03-11");
    expect(nextOccurrenceDate("RRULE:FREQ=WEEKLY;BYDAY=MO", "2024-03-06")).toBe("2024-03-11");
  });

  it("accepts an explicit dtstart option", () => {
    expect(
      nextOccurrenceDate("FREQ=WEEKLY;BYDAY=MO", "2024-03-06", { dtstart: "2024-01-01" }),
    ).toBe("2024-03-11");
  });

  it("gives the same answer whenever it is called", () => {
    const a = nextOccurrenceDate("FREQ=MONTHLY;BYMONTHDAY=1", "2024-03-10");
    const b = nextOccurrenceDate("FREQ=MONTHLY;BYMONTHDAY=1", "2024-03-10");
    expect(a).toBe("2024-04-01");
    expect(b).toBe(a);
  });
});

describe("validation", () => {
  it("recognises valid rules", () => {
    expect(isValidRrule("FREQ=DAILY")).toBe(true);
    expect(isValidRrule(DAILY)).toBe(true);
    expect(isValidRrule(MONTHLY_LAST)).toBe(true);
  });

  it("rejects junk", () => {
    for (const bad of ["", "   ", "not a rule", "FREQ=NEVER"]) {
      expect(isValidRrule(bad), `expected ${JSON.stringify(bad)} to be invalid`).toBe(false);
    }
  });

  it("throws rather than guessing on an empty rule", () => {
    expect(() => nextOccurrence("", "2024-03-01")).toThrow(/RRULE/);
  });

  it("describes a rule for the UI, and returns null when it cannot", () => {
    expect(describeRule("FREQ=DAILY")).toMatch(/day/i);
    expect(describeRule(WEEKLY_MON)).toMatch(/week/i);
    expect(describeRule("garbage")).toBeNull();
  });
});

describe("every month from the end of a month", () => {
  it("uses the last day of a short month and comes back to the 31st", () => {
    expect(nextInstanceAfterCompletion("FREQ=MONTHLY", "2027-01-31")).toBe("2027-02-28");
    expect(nextInstanceAfterCompletion("FREQ=MONTHLY", "2027-02-28", { monthDay: 31 })).toBe("2027-03-31");
    expect(nextInstanceAfterCompletion("FREQ=MONTHLY", "2027-04-30", { monthDay: 30 })).toBe("2027-05-30");
  });
  it("follows a task you moved to another day", () => expect(nextInstanceAfterCompletion("FREQ=MONTHLY", "2027-03-10", { monthDay: 31 })).toBe("2027-04-10"));
});
