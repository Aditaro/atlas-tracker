import { describe, expect, it } from "vitest";
import { ratio } from "./shared";

describe("ratio", () => {
  it("0/0 is 0, not NaN", () => {
    expect(ratio(0, 0)).toBe(0);
  });

  it("divides normally", () => {
    expect(ratio(3, 4)).toBe(0.75);
  });

  it("a nonzero numerator over a zero denominator is 0, not Infinity", () => {
    expect(ratio(5, 0)).toBe(0);
  });

  it("a negative denominator is treated as 0", () => {
    expect(ratio(5, -1)).toBe(0);
  });
});
