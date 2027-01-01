import { describe, expect, it } from "vitest";
import { mediaInputSchema, mediaPatchSchema, progressText, withStatusDates } from "./media-shared";

const today = "2026-12-20";
describe("media", () => {
  it("validates rating and date order", () => {
    expect(mediaInputSchema.safeParse({ kind: "anime", title: "A", rating: 11 }).success).toBe(false);
    expect(mediaInputSchema.safeParse({ kind: "anime", title: "A", rating: 9 }).success).toBe(true);
    expect(mediaInputSchema.safeParse({ kind: "anime", title: " ", }).success).toBe(false);
    expect(mediaInputSchema.safeParse({ kind: "movie", title: "A", startedOn: "2026-02-02", finishedOn: "2026-02-01" }).success).toBe(false);
    expect(mediaPatchSchema.safeParse({}).success).toBe(false);
    expect(mediaPatchSchema.safeParse({ rating: null }).success).toBe(true);
  });
  it("says how far along a title is", () => {
    const at = (kind: Parameters<typeof progressText>[0]["kind"], done: number, total: number | null, progress: string | null = null) => progressText({ kind, done, total, progress });
    expect(at("anime", 5, 12)).toBe("Ep 5 of 12");
    expect(at("manga", 88, null)).toBe("Ch 88");
    expect(at("show", 0, 1)).toBe("1 episode");
    expect([at("manhwa", 88, 201), at("manhua", 0, 12), at("light_novel", 3, null)]).toEqual(["Ch 88 of 201", "12 chapters", "Ch 3"]);
    expect(at("book", 0, 300)).toBe("0 of 300");
    expect(at("book", 40, null)).toBe("40 so far");
    expect(at("anime", 0, null)).toBeNull();
    expect(at("game", 3, 9, "Second island")).toBe("Second island");
  });
  it("stamps dates on status change without overwriting", () => {
    const none = { startedOn: null, finishedOn: null };
    expect(withStatusDates({ status: "in_progress" }, none, today)).toMatchObject({ startedOn: today });
    expect(withStatusDates({ status: "completed" }, none, today)).toMatchObject({ startedOn: today, finishedOn: today });
    expect(withStatusDates({ status: "completed" }, { startedOn: "2026-12-01", finishedOn: null }, today)).toMatchObject({ finishedOn: today });
    expect(withStatusDates({ status: "completed", finishedOn: "2026-12-05" }, { startedOn: "2026-12-01", finishedOn: null }, today).finishedOn).toBe("2026-12-05");
    expect(withStatusDates({ status: "planned" }, none, today)).toEqual({ status: "planned" });
    // An explicit finish before the start is left for the route to reject, not rewritten.
    expect(withStatusDates({ finishedOn: "2026-04-01" }, { startedOn: "2026-05-01", finishedOn: null }, today).finishedOn).toBe("2026-04-01");
    // A stamped finish is still clamped to a future-dated start.
    expect(withStatusDates({ status: "completed", startedOn: "2027-01-01" }, none, today)).toMatchObject({ finishedOn: "2027-01-01" });
    expect(withStatusDates({ status: "completed", startedOn: null, finishedOn: null }, { status: "completed", ...none }, today)).toEqual({ status: "completed", startedOn: null, finishedOn: null });
  });
});
