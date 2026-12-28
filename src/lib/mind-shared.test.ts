import { describe, expect, it } from "vitest";
import {
  editedLabel,
  hobbyInputSchema,
  hobbySessionSchema,
  IDEA_STATUSES,
  ideaInputSchema,
  ideaPatchSchema,
  meditationSchema,
} from "./mind-shared";

const id = "00000000-0000-4000-8000-000000000001";

describe("editedLabel", () => {
  const at = new Date("2026-12-26T18:15:00Z");
  const say = (created: Date, updated: Date, zone: string, today = "2026-12-28") => editedLabel(created, updated, zone, today).replace(/\s/g, " ");

  it("uses the day and the clock of the person's own time zone", () => {
    expect(say(new Date(0), at, "Asia/Kolkata")).toBe("Edited 26 Dec, 11:45 PM");
    expect(say(new Date(0), at, "Asia/Tokyo")).toBe("Edited 27 Dec, 3:15 AM");
  });

  it("says added until something changes, and the year once it is another one", () => {
    expect(say(at, at, "Asia/Kolkata")).toBe("Added 26 Dec, 11:45 PM");
    expect(say(new Date(0), at, "Asia/Kolkata", "2027-01-02")).toBe("Edited 26 Dec 2026, 11:45 PM");
  });
});

describe("ideaInputSchema", () => {
  it("applies body and status defaults and trims text", () => {
    const result = ideaInputSchema.parse({ title: "  Build an atlas  ", body: "  Notes  " });
    expect(result).toMatchObject({ title: "Build an atlas", body: "Notes", status: "raw" });
    expect(ideaInputSchema.parse({ title: "Idea" })).toMatchObject({ body: null, status: "raw" });
  });

  it("accepts every status and inclusive text boundaries", () => {
    for (const status of IDEA_STATUSES) {
      expect(ideaInputSchema.safeParse({ title: "Idea", status }).success).toBe(true);
    }
    expect(ideaInputSchema.safeParse({
      id,
      title: "x".repeat(200),
      body: "x".repeat(10_000),
      status: "built",
    }).success).toBe(true);
    expect(ideaInputSchema.safeParse({ title: "Idea", body: null }).success).toBe(true);
  });

  it("rejects invalid ids, statuses, and titles or bodies outside their limits", () => {
    const invalid = [
      { id: "bad" },
      { title: " " },
      { title: "x".repeat(201) },
      { body: "x".repeat(10_001) },
      { status: "other" },
      { body: 42 },
    ];
    for (const override of invalid) {
      expect(ideaInputSchema.safeParse({ title: "Idea", ...override }).success).toBe(false);
    }
  });
});

describe("ideaPatchSchema", () => {
  it("accepts any real partial update", () => {
    expect(ideaPatchSchema.parse({ title: "  New title  " })).toEqual({ title: "New title" });
    expect(ideaPatchSchema.safeParse({ body: null }).success).toBe(true);
    expect(ideaPatchSchema.safeParse({ status: "exploring" }).success).toBe(true);
    expect(ideaPatchSchema.safeParse({ title: "Title", body: "Body", status: "shelved" }).success).toBe(true);
  });

  it("rejects an empty patch and invalid field values", () => {
    expect(ideaPatchSchema.safeParse({}).success).toBe(false);
    expect(ideaPatchSchema.safeParse({ title: " " }).success).toBe(false);
    expect(ideaPatchSchema.safeParse({ title: "x".repeat(201) }).success).toBe(false);
    expect(ideaPatchSchema.safeParse({ body: "x".repeat(10_001) }).success).toBe(false);
    expect(ideaPatchSchema.safeParse({ status: "other" }).success).toBe(false);
  });
});

describe("hobbyInputSchema", () => {
  it("accepts and trims a valid hobby", () => {
    expect(hobbyInputSchema.parse({ id, name: "  Chess  " })).toEqual({ id, name: "Chess" });
    expect(hobbyInputSchema.safeParse({ name: "x".repeat(60) }).success).toBe(true);
  });

  it("rejects bad ids and empty or oversized names", () => {
    expect(hobbyInputSchema.safeParse({ id: "bad", name: "Chess" }).success).toBe(false);
    expect(hobbyInputSchema.safeParse({ name: " " }).success).toBe(false);
    expect(hobbyInputSchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
  });
});

describe("hobbySessionSchema", () => {
  const validSession = { date: "2026-12-23" };

  it("defaults minutes and note to null and trims notes", () => {
    expect(hobbySessionSchema.parse(validSession)).toMatchObject({ minutes: null, note: null });
    expect(hobbySessionSchema.parse({ ...validSession, note: "  Practice  " }).note).toBe("Practice");
  });

  it("accepts minute boundaries, nulls, and real dates", () => {
    for (const minutes of [1, 1440, null]) {
      expect(hobbySessionSchema.safeParse({ ...validSession, minutes }).success).toBe(true);
    }
    expect(hobbySessionSchema.safeParse({
      ...validSession,
      id,
      date: "2028-02-29",
      minutes: 60,
      note: "x".repeat(1000),
    }).success).toBe(true);
  });

  it("rejects invalid dates, minutes, notes, and ids", () => {
    const invalid = [
      { id: "bad" },
      { date: "2026-02-29" },
      { date: "23 December 2026" },
      { minutes: 0 },
      { minutes: -1 },
      { minutes: 1441 },
      { minutes: 1.5 },
      { note: "x".repeat(1001) },
    ];
    for (const override of invalid) {
      expect(hobbySessionSchema.safeParse({ ...validSession, ...override }).success).toBe(false);
    }
  });
});

describe("meditationSchema", () => {
  const validMeditation = { date: "2026-12-23", minutes: 10 };

  it("requires minutes and defaults nullable kind and note", () => {
    expect(meditationSchema.safeParse({ date: "2026-12-23" }).success).toBe(false);
    expect(meditationSchema.parse(validMeditation)).toMatchObject({ kind: null, note: null });
    expect(meditationSchema.parse({ ...validMeditation, kind: "  Breath  ", note: "  Calm  " })).toMatchObject({
      kind: "Breath",
      note: "Calm",
    });
  });

  it("accepts minute and text boundaries", () => {
    for (const minutes of [1, 1440]) {
      expect(meditationSchema.safeParse({ ...validMeditation, minutes }).success).toBe(true);
    }
    expect(meditationSchema.safeParse({
      ...validMeditation,
      id,
      date: "2028-02-29",
      kind: "x".repeat(60),
      note: "x".repeat(2000),
    }).success).toBe(true);
  });

  it("rejects invalid dates, minutes, text, and ids", () => {
    const invalid = [
      { id: "bad" },
      { date: "2026-02-29" },
      { date: "" },
      { minutes: 0 },
      { minutes: -10 },
      { minutes: 1441 },
      { minutes: 1.5 },
      { kind: "x".repeat(61) },
      { note: "x".repeat(2001) },
    ];
    for (const override of invalid) {
      expect(meditationSchema.safeParse({ ...validMeditation, ...override }).success).toBe(false);
    }
  });
});
