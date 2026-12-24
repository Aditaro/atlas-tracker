import { describe, expect, it } from "vitest";
import { previousStatsPeriod, resolveStatsPeriod, resolveStatsWindow } from "./period";

describe("resolveStatsPeriod", () => {
  it("defaults to 30 days ending today", () => {
    const period = resolveStatsPeriod("2026-09-03");
    expect(period).toEqual({ days: 30, from: "2026-08-05", to: "2026-09-03" });
  });

  it("honours an explicit window", () => {
    const period = resolveStatsPeriod("2026-09-03", 7);
    expect(period).toEqual({ days: 7, from: "2026-08-28", to: "2026-09-03" });
  });

  it("a 1-day window is just today", () => {
    const period = resolveStatsPeriod("2026-09-03", 1);
    expect(period).toEqual({ days: 1, from: "2026-09-03", to: "2026-09-03" });
  });
});

it("allows only the supported review windows", () => {
  expect(resolveStatsWindow("7")).toBe(7);
  expect(resolveStatsWindow("90")).toBe(90);
  expect(resolveStatsWindow("31")).toBe(30);
});

it("builds the immediately preceding period without an overlap", () => {
  expect(previousStatsPeriod(resolveStatsPeriod("2026-09-03", 7))).toEqual({
    days: 7, from: "2026-08-21", to: "2026-08-27",
  });
});
