import { describe, expect, it } from "vitest";
import {
  classifyHabitReplayStatus,
  habitLogKey,
  replaceQueuedHabitLog,
  type QueuedHabitLog,
} from "./offline-outbox";

function entry(
  id: string,
  habitId: string,
  date: string,
  value: number,
  createdAt: number,
): QueuedHabitLog {
  return {
    id,
    key: habitLogKey(habitId, date),
    kind: "habit-log",
    payload: { habitId, date, value, logId: id },
    createdAt,
  };
}

describe("offline habit outbox contracts", () => {
  it("keeps only retriable failures in the queue", () => {
    expect(classifyHabitReplayStatus(500)).toBe("retry");
    expect(classifyHabitReplayStatus(503)).toBe("retry");
    expect(classifyHabitReplayStatus(400)).toBe("discard");
    expect(classifyHabitReplayStatus(404)).toBe("discard");
    expect(classifyHabitReplayStatus(401)).toBe("reauth");
  });

  it("keeps the newest intended value for one habit/day", () => {
    const checked = entry("one", "habit-a", "2026-09-26", 1, 10);
    const unchecked = entry("two", "habit-a", "2026-09-26", 0, 20);

    expect(replaceQueuedHabitLog([checked], unchecked)).toEqual([unchecked]);
  });

  it("does not collapse different habits or days", () => {
    const first = entry("one", "habit-a", "2026-09-26", 1, 20);
    const second = entry("two", "habit-b", "2026-09-26", 1, 10);
    const third = entry("three", "habit-a", "2026-09-27", 1, 30);

    expect(replaceQueuedHabitLog([first, third], second).map((item) => item.id)).toEqual([
      "two",
      "one",
      "three",
    ]);
  });
});
