import { describe, expect, it } from "vitest";
import { describeTime, eventInputSchema } from "./shared";

const validEvent = { title: "Dentist", date: "2026-12-23" };
const id = "00000000-0000-4000-8000-000000000001";

describe("eventInputSchema", () => {
  it("applies defaults and trims text", () => {
    const result = eventInputSchema.parse({
      ...validEvent,
      title: "  Dentist  ",
      description: "  Check-up  ",
      location: "  Clinic  ",
      withWhom: "  Sam  ",
    });

    expect(result).toMatchObject({
      title: "Dentist",
      description: "Check-up",
      location: "Clinic",
      withWhom: "Sam",
      kind: "event",
    });
    expect(result.startTime).toBeUndefined();
    expect(result.endTime).toBeUndefined();
  });

  it("accepts a complete event and inclusive field boundaries", () => {
    expect(eventInputSchema.safeParse({
      id,
      title: "x".repeat(200),
      description: "x".repeat(2000),
      date: "2028-02-29",
      startTime: "00:00",
      endTime: "23:59",
      kind: "milestone",
      location: "x".repeat(200),
      withWhom: "x".repeat(200),
      rating: 5,
    }).success).toBe(true);

    for (const rating of [1, 5]) {
      expect(eventInputSchema.safeParse({ ...validEvent, rating }).success).toBe(true);
    }
    expect(eventInputSchema.safeParse({ ...validEvent, startTime: null, endTime: null }).success).toBe(true);
  });

  it("rejects empty, oversized, and wrongly typed fields", () => {
    const invalid = [
      { title: " " },
      { title: "x".repeat(201) },
      { description: "x".repeat(2001) },
      { location: "x".repeat(201) },
      { withWhom: "x".repeat(201) },
      { rating: 0 },
      { rating: 6 },
      { rating: 1.5 },
      { kind: "other" },
      { id: "not-a-uuid" },
    ];

    for (const override of invalid) {
      expect(eventInputSchema.safeParse({ ...validEvent, ...override }).success).toBe(false);
    }
  });

  it("validates wall-clock times and their ordering", () => {
    const invalid = [
      { startTime: "24:00" },
      { startTime: "9:00" },
      { startTime: "12:60" },
      { endTime: "10:00" },
      { startTime: "10:00", endTime: "10:00" },
      { startTime: "10:00", endTime: "09:59" },
    ];

    for (const override of invalid) {
      expect(eventInputSchema.safeParse({ ...validEvent, ...override }).success).toBe(false);
    }
    expect(eventInputSchema.safeParse({ ...validEvent, startTime: "10:00" }).success).toBe(true);
  });

  it("accepts real calendar dates and rejects bad dates", () => {
    expect(eventInputSchema.safeParse({ ...validEvent, date: "2028-02-29" }).success).toBe(true);
    for (const date of ["2026-02-29", "2026-13-01", "2026-1-01", "", "not-a-date"]) {
      expect(eventInputSchema.safeParse({ ...validEvent, date }).success).toBe(false);
    }
  });
});

describe("describeTime", () => {
  it("describes all-day, start-only, and ranged events", () => {
    expect(describeTime(null, null)).toBe("All day");
    expect(describeTime(null, "19:00")).toBe("All day");
    expect(describeTime("19:00", null)).toBe("19:00");
    expect(describeTime("19:00", "20:30")).toBe("19:00–20:30");
  });
});
