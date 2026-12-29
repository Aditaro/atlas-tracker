import { describe, expect, it } from "vitest";
import { parseMetricCSV, seriesKey } from "./metrics-shared";

describe("metrics", () => {
  it("makes stable keys", () => {
    expect(seriesKey("Body weight (kg)")).toBe("body_weight_kg");
    expect(seriesKey("!!!")).toBe("metric");
  });
  it("reads headered csv, keeps the last value per date, reports bad lines", () => {
    const r = parseMetricCSV("Date,Steps\n03/04/2026,\"8,200\"\n04/04/2026,9100\n03/04/2026,8300\n05/04/2026,n/a\nx,5\n");
    expect(r.points).toEqual([{ date: "2026-04-03", value: 8300 }, { date: "2026-04-04", value: 9100 }]);
    expect(r.skipped.map((s) => s.line)).toEqual([5, 6]);
  });
  it("reads headerless csv and ignores extra columns", () => {
    const r = parseMetricCSV("2026-04-03,71.5,morning\n2026-04-04,71.2,morning\n");
    expect(r.points.map((p) => p.value)).toEqual([71.5, 71.2]);
  });
  it("flags a file with no dated numbers", () => {
    expect(parseMetricCSV("a,b\nc,d").unrecognised).toBe(true);
  });
});

describe("other ways of writing", () => {
  it("keeps names in other scripts apart", () => {
    expect(seriesKey("वज़न")).not.toBe(seriesKey("नींद"));
    expect(seriesKey("Body weight (kg)")).toBe("body_weight_kg");
  });
  it("reads a decimal comma", () => expect(parseMetricCSV('2026-12-01,"79,4"\n2026-12-02,"1,250"').points.map((p) => p.value)).toEqual([79.4, 1250]));
});
