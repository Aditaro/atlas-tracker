import { describe, expect, it } from "vitest";

import {
  bucketFor,
  bucketTasks,
  compareTasks,
  lateness,
  type BucketableTask,
} from "./grouping";

const TODAY = "2026-09-02"; // a Wednesday

const task = (
  scheduledFor: string | null,
  extra: Partial<BucketableTask> = {},
): BucketableTask => ({
  id: scheduledFor ?? "none",
  scheduledFor,
  priority: "none",
  sort: 0,
  ...extra,
});

describe("bucketFor", () => {
  it("separates late from today", () => {
    /*
     * Not one bucket. A task you meant to do on Tuesday is a different thing
     * from one you planned for this morning, and merging them hides how long
     * something has been slipping.
     */
    expect(bucketFor(task("2026-09-01"), TODAY)).toBe("overdue");
    expect(bucketFor(task(TODAY), TODAY)).toBe("today");
  });

  it("names tomorrow, then the rest of this week, then later", () => {
    expect(bucketFor(task("2026-09-03"), TODAY)).toBe("tomorrow");
    expect(bucketFor(task("2026-09-04"), TODAY)).toBe("this_week");
    // Sunday the 6th closes the Monday-start week.
    expect(bucketFor(task("2026-09-06"), TODAY)).toBe("this_week");
    expect(bucketFor(task("2026-09-07"), TODAY)).toBe("later");
  });

  it("puts an undated task in its own bucket, not at the end of Later", () => {
    expect(bucketFor(task(null), TODAY)).toBe("someday");
  });

  it("handles a task scheduled on a Sunday, when today IS Sunday", () => {
    // endOfWeek(Sunday) is that same Sunday, so "tomorrow" must still win
    // over a this_week comparison that would otherwise say Later.
    expect(bucketFor(task("2026-09-07"), "2026-09-06")).toBe("tomorrow");
    expect(bucketFor(task("2026-09-08"), "2026-09-06")).toBe("later");
  });

  it("crosses a year boundary without confusion", () => {
    expect(bucketFor(task("2027-01-01"), "2026-12-31")).toBe("tomorrow");
    expect(bucketFor(task("2026-12-31"), "2027-01-01")).toBe("overdue");
  });
});

describe("compareTasks", () => {
  it("sorts by date before priority", () => {
    /*
     * Priority first would float an urgent task due next month above an
     * ordinary one due today, which is not what anyone means by urgent.
     */
    const urgentLater = task("2026-09-20", { priority: "urgent" });
    const plainToday = task(TODAY, { priority: "none" });
    expect([urgentLater, plainToday].sort(compareTasks)[0]).toBe(plainToday);
  });

  it("uses priority to break a date tie", () => {
    const low = task(TODAY, { id: "low", priority: "low" });
    const high = task(TODAY, { id: "high", priority: "high" });
    expect([low, high].sort(compareTasks).map((t) => t.id)).toEqual([
      "high",
      "low",
    ]);
  });

  it("falls back to the user's own order", () => {
    const second = task(TODAY, { id: "b", sort: 2 });
    const first = task(TODAY, { id: "a", sort: 1 });
    expect([second, first].sort(compareTasks).map((t) => t.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("ranks a dated task above an undated one", () => {
    const dated = task("2026-12-01", { id: "dated" });
    const undated = task(null, { id: "undated", priority: "urgent" });
    expect([undated, dated].sort(compareTasks).map((t) => t.id)).toEqual([
      "dated",
      "undated",
    ]);
  });
});

describe("bucketTasks", () => {
  it("groups, orders the groups, and sorts within them", () => {
    const buckets = bucketTasks(
      [
        task("2026-09-20", { id: "later" }),
        task(null, { id: "someday" }),
        task(TODAY, { id: "today-low", priority: "low" }),
        task("2026-08-30", { id: "late" }),
        task(TODAY, { id: "today-urgent", priority: "urgent" }),
      ],
      TODAY,
    );
    expect(buckets.map((b) => b.key)).toEqual([
      "overdue",
      "today",
      "later",
      "someday",
    ]);
    expect(buckets[1].tasks.map((t) => t.id)).toEqual([
      "today-urgent",
      "today-low",
    ]);
  });

  it("drops empty buckets rather than showing bare headings", () => {
    expect(bucketTasks([task(TODAY)], TODAY).map((b) => b.key)).toEqual(["today"]);
  });

  it("is empty for no tasks", () => {
    expect(bucketTasks([], TODAY)).toEqual([]);
  });
});

describe("lateness", () => {
  it("says how late in words, and nothing when it isn't late", () => {
    expect(lateness(TODAY, TODAY)).toBeNull();
    expect(lateness("2026-09-10", TODAY)).toBeNull();
    expect(lateness(null, TODAY)).toBeNull();
    expect(lateness("2026-09-01", TODAY)).toBe("since yesterday");
    expect(lateness("2026-08-30", TODAY)).toBe("3 days ago");
    // Six days is still counted in days; eight rounds to "last week".
    expect(lateness("2026-08-27", TODAY)).toBe("6 days ago");
    expect(lateness("2026-08-25", TODAY)).toBe("last week");
    expect(lateness("2026-08-05", TODAY)).toBe("4 weeks ago");
  });

  it("does not run a loop over a task late by years", () => {
    expect(lateness("2019-01-01", TODAY)).toBe("a long time ago");
  });
});
