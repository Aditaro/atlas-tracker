import { describe, expect, it } from "vitest";
import { photoSets, sameSet } from "./photo-sets";

const photo = (date: string, series: string | null, candid = false) => ({ date, series, candid });

describe("photoSets", () => {
  it("keeps each set's own run, whatever the capitals, and leaves candid photos out", () => {
    const sets = photoSets([
      photo("2026-12-29", "Face"), photo("2026-12-29", null, true), photo("2026-12-28", "face"), photo("2026-12-28", null),
      photo("2026-12-27", "Face"), photo("2026-12-26", null, true), photo("2026-12-20", "Room"),
    ], "2026-12-29");
    expect(sets.map((s) => [s.name, s.photos.length, s.run.current, s.hasToday])).toEqual([["Everyday", 1, 1, false], ["Face", 3, 3, true], ["Room", 1, 0, false]]);
  });
  it("treats no name as Everyday", () => {
    expect([sameSet(null, "everyday"), sameSet(" Face ", "FACE"), sameSet(null, "Face")]).toEqual([true, true, false]);
  });
});
