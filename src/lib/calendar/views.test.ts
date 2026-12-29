import { describe, expect, it } from "vitest";
import { rangeOf, readView, step, viewLabel } from "@/lib/calendar/views";

const today = "2026-12-29"; // a Tuesday
describe("the calendar's views", () => {
  it("reads the address, and never trusts it", () => {
    expect(readView({}, today)).toEqual({ view: "month", date: today });
    expect(readView({ view: "week", date: "2026-02-28" }, today)).toEqual({ view: "week", date: "2026-02-28" });
    expect(readView({ view: "year", date: "2026-02-31" }, today)).toEqual({ view: "month", date: today });
    expect(readView({ view: "constructor" }, today).view).toBe("month");
  });
  it("loads the week around a day, from the day your week starts", () => {
    expect(rangeOf("day", today, 1)).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(rangeOf("week", today, 0)).toEqual({ from: "2026-12-27", to: "2027-01-02" });
    expect(rangeOf("month", today, 0)).toEqual({ from: "2026-11-29", to: "2027-01-02" });
  });
  it("steps along, over the end of a year and a short month", () => {
    expect(step("day", "2026-12-31", 1, today)).toBe("2027-01-01");
    expect(step("week", today, -1, today)).toBe("2026-12-22");
    expect(step("month", "2026-01-31", 1, today)).toBe("2026-02-01");
    expect(step("month", "2027-01-15", -1, today)).toBe(today);
  });
  it("says where you are", () => {
    expect(viewLabel("day", today, today, 1)).toBe("Today, 29 Dec");
    expect(viewLabel("day", "2027-01-01", today, 1)).toBe("Friday, 1 Jan 2027");
    expect(viewLabel("week", today, today, 1)).toBe("28 Dec – 3 Jan 2027");
    expect(viewLabel("month", "2026-11-05", today, 1)).toBe("November");
  });
});
