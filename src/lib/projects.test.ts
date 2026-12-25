import { describe, expect, it } from "vitest";
import { deadline, projectInputSchema, projectPatchSchema, projectProgress } from "./projects";

const task = (status: string, recurrenceRule: string | null = null) => ({ status, recurrenceRule });
const goal = (status: string, complete: boolean | null = null) => ({ status, progress: complete === null ? null : { complete } });

describe("projects", () => {
  it("counts tasks and goals together", () => {
    expect(projectProgress([task("done"), task("todo")], [goal("achieved"), goal("active", false)])).toEqual({ done: 2, total: 4, pct: 50 });
    expect(projectProgress([], [goal("active", true)])).toEqual({ done: 1, total: 1, pct: 100 });
  });
  it("isn't held back by what repeats, was cancelled or was dropped", () => {
    expect(projectProgress([task("done"), task("todo", "FREQ=DAILY"), task("cancelled")], [goal("abandoned", true)])).toEqual({ done: 1, total: 1, pct: 100 });
  });
  it("says how long is left, and how long it is over", () => {
    expect(["2026-01-11", "2026-01-10", "2026-01-08"].map((d) => deadline(d, "2026-01-10"))).toEqual(["By 11 Jan, 1 day left", "By 10 Jan, today", "By 8 Jan, 2 days over"]);
  });
  it("has no percentage with nothing in it", () => expect(projectProgress([], []).pct).toBeNull());
  it("trims names and refuses empty ones, bad days and empty changes", () => {
    expect(projectInputSchema.parse({ name: `  ${"x".repeat(80)}  ` }).name).toBe("x".repeat(80));
    for (const bad of [{ name: " " }, { name: "x".repeat(81) }, { name: "Shelf", dueOn: "2026-02-30" }]) expect(projectInputSchema.safeParse(bad).success).toBe(false);
    expect(projectPatchSchema.safeParse({}).success).toBe(false);
    expect(projectPatchSchema.safeParse({ finished: true }).success).toBe(true);
  });
});
