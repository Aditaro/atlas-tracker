import { describe, expect, it } from "vitest";
import { problemSchema } from "./practice";

describe("problemSchema", () => {
  it("accepts web links only and a real difficulty", () => {
    const base = { date: "2026-12-01", title: "Two Sum" };
    expect(problemSchema.safeParse({ ...base, url: "https://leetcode.com/x" }).success).toBe(true);
    expect(problemSchema.safeParse({ ...base, url: "javascript:alert(1)" }).success).toBe(false);
    expect(problemSchema.safeParse({ ...base, difficulty: "trivial" }).success).toBe(false);
    expect(problemSchema.safeParse({ ...base, date: "nope" }).success).toBe(false);
  });
});
