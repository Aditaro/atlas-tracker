import { describe, expect, it } from "vitest";
import { parseTags } from "./voice-shared";

describe("parseTags", () => {
  it("normalises, dedupes and caps", () => {
    expect(parseTags("Gym, #idea ,gym,\n Work")).toEqual(["gym", "idea", "work"]);
    expect(parseTags(" , ,")).toEqual([]);
    expect(parseTags(Array.from({ length: 20 }, (_, i) => `t${i}`).join(",")).length).toBe(10);
  });
});
