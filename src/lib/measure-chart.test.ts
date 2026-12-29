import { describe, expect, it } from "vitest";
import { addDays, diffDays } from "@/lib/dates";
import { byMonth, changeIn, chartRuns, runFor, thin, type Reading } from "@/lib/measure-chart";

const today = "2026-12-29";
/** One a day up to today, oldest first. */
const daily = (days: number, value: (i: number) => number = (i) => i): Reading[] => Array.from({ length: days }, (_, i) => ({ date: addDays(today, i - days + 1), value: value(i) }));

describe("thin", () => {
  it("leaves a short run alone", () => {
    expect(thin(daily(120))).toHaveLength(120);
    expect(thin([])).toEqual([]);
  });
  it("keeps the ends, the highest and the lowest of a long one, in order", () => {
    const run = daily(3650, (i) => (i === 1777 ? 999 : i === 2002 ? -999 : 50 + (i % 7))), out = thin(run);
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out.length).toBeGreaterThan(110);
    for (const i of [0, 1777, 2002, 3649]) expect(out).toContain(run[i]);
    expect(out.every((p, i) => i === 0 || diffDays(p.date, out[i - 1].date) > 0)).toBe(true);
  });
});

describe("runs", () => {
  it("sends one list when it is short, and cuts it to the time asked for", () => {
    const runs = chartRuns(daily(100), today);
    expect(Object.keys(runs)).toEqual(["all"]);
    expect(runFor(runs, "month", today)[0].date).toBe("2026-11-29");
    expect(runFor(runs, "all", today)).toHaveLength(100);
  });
  it("keeps every day of the last month, however long the history", () => {
    const runs = chartRuns(daily(3650), today);
    expect(runFor(runs, "month", today)).toHaveLength(31);
    expect(runFor(runs, "quarter", today)).toHaveLength(92);
    expect(runFor(runs, "year", today)[0].date).toBe("2025-12-29");
    expect(runs.all[0].value).toBe(0);
  });
});

describe("changeIn", () => {
  const run = (a: number, b: number): Reading[] => [{ date: "2025-12-02", value: a }, { date: today, value: b }];
  it("says which way and by how much, without rounding noise", () => {
    expect(changeIn(run(71.2, 70.5), "month", "kg", today)).toBe("down 0.7 kg this month");
    expect(changeIn(run(9000, 10250), "year", null, today)).toBe("up 1,250 in a year");
    expect(changeIn(run(1, 2), "all", "cm", today)).toBe("up 1 cm since 2 Dec 2025");
  });
  it("says when nothing changed, and nothing when there is one reading", () => {
    expect(changeIn(run(70, 70), "month", "kg", today)).toBe("no change this month");
    expect(changeIn(run(70, 70), "quarter", "kg", today)).toBe("no change in 3 months");
    expect(changeIn(run(70, 70), "all", "kg", today)).toBe("no change since 2 Dec 2025");
    expect(changeIn(run(70, 71).slice(1), "month", "kg", today)).toBeNull();
  });
});

it("byMonth keeps the order things came in", () => {
  const list = [{ date: "2026-12-02" }, { date: "2026-12-01" }, { date: "2025-12-31" }];
  expect(byMonth(list)).toEqual([["2026-12", list.slice(0, 2)], ["2025-12", list.slice(2)]]);
});
