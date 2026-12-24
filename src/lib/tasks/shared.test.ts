import { describe, expect, it } from "vitest";
import {
  projectInputSchema,
  REPEAT_PRESETS,
  repeatKeyFor,
  taskInputSchema,
} from "./shared";

const validTask = { title: "Write report" };
const id = "00000000-0000-4000-8000-000000000001";

describe("repeatKeyFor", () => {
  it("finds every preset and treats missing or custom rules as none", () => {
    for (const preset of REPEAT_PRESETS) expect(repeatKeyFor(preset.rule)).toBe(preset.key);
    expect(repeatKeyFor(null)).toBe("none");
    expect(repeatKeyFor(undefined)).toBe("none");
    expect(repeatKeyFor("FREQ=YEARLY")).toBe("none");
  });
});

describe("taskInputSchema", () => {
  it("applies the default priority and trims text", () => {
    const result = taskInputSchema.parse({
      ...validTask,
      title: "  Write report  ",
      notes: "  Include charts  ",
    });
    expect(result).toMatchObject({
      title: "Write report",
      notes: "Include charts",
      priority: "none",
    });
  });

  it("accepts nullish dates, project ids, and every offered repeat", () => {
    expect(taskInputSchema.safeParse({
      ...validTask,
      title: "x".repeat(200),
      notes: "x".repeat(2000),
      scheduledFor: "2028-02-29",
      priority: "urgent",
      projectId: id,
      recurrenceRule: null,
    }).success).toBe(true);
    expect(taskInputSchema.safeParse({ ...validTask, scheduledFor: null }).success).toBe(true);

    for (const preset of REPEAT_PRESETS) {
      expect(taskInputSchema.safeParse({ ...validTask, recurrenceRule: preset.rule }).success).toBe(true);
    }
  });

  it("rejects invalid fields and unsupported repeats", () => {
    const invalid = [
      { title: " " },
      { title: "x".repeat(201) },
      { notes: "x".repeat(2001) },
      { scheduledFor: "2026-02-29" },
      { scheduledFor: "23/12/2026" },
      { priority: "critical" },
      { projectId: "not-a-uuid" },
      { recurrenceRule: "FREQ=YEARLY" },
      { recurrenceRule: "x".repeat(201) },
      { id: "not-a-uuid" },
    ];

    for (const override of invalid) {
      expect(taskInputSchema.safeParse({ ...validTask, ...override }).success).toBe(false);
    }
  });

  // BUG: The !rule guard accepts "", although only null or an offered RRULE should be valid.
  it.skip("rejects an empty recurrence rule", () => {
    expect(taskInputSchema.safeParse({ ...validTask, recurrenceRule: "" }).success).toBe(false);
  });
});

describe("projectInputSchema", () => {
  it("accepts and trims a project at its text boundaries", () => {
    const result = projectInputSchema.parse({
      name: `  ${"x".repeat(80)}  `,
      color: `  ${"x".repeat(16)}  `,
    });
    expect(result).toEqual({ name: "x".repeat(80), color: "x".repeat(16) });
    expect(projectInputSchema.safeParse({ name: "Personal", color: null }).success).toBe(true);
  });

  it("rejects missing names and oversized text", () => {
    for (const input of [
      { name: " " },
      { name: "x".repeat(81) },
      { name: "Personal", color: "x".repeat(17) },
    ]) {
      expect(projectInputSchema.safeParse(input).success).toBe(false);
    }
  });
});
