import { describe, expect, it } from "vitest";
import { duel, foeFor } from "./duel";

describe("the day's duel", () => {
  it("gives each weekday its own opponent", () => {
    expect(foeFor("2026-12-27")).toBe("Ronin");
    expect(foeFor("2026-12-28")).toBe("Pawn");
    expect(foeFor("2026-12-26")).toBe("King");
  });
  it("takes health off for what is done, including part of a thing", () => {
    expect(duel([1, 0, 0.5, 0])).toEqual({ total: 4, left: 3, health: 0.625 });
    expect(duel([1, 3])).toEqual({ total: 2, left: 0, health: 0 });
    expect(duel([-1])).toEqual({ total: 1, left: 1, health: 1 });
  });
  it("has nobody to fight on an empty day", () => {
    expect(duel([])).toEqual({ total: 0, left: 0, health: 1 });
  });
});
