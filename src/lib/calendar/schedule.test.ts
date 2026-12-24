import { describe, expect, it } from "vitest";

import { scheduleState } from "./schedule";

const now = new Date("2026-09-14T09:00:00.000Z");
const item = (overrides: Partial<{ allDay: boolean; startsAt: Date; endsAt: Date | null }>) => ({
  id: "event",
  title: "Planning",
  kind: "event" as const,
  allDay: false,
  date: "2026-09-14",
  startTime: "10:00",
  startsAt: new Date("2026-09-14T10:00:00.000Z"),
  endsAt: null,
  ...overrides,
});

describe("scheduleState", () => {
  it("keeps all-day entries distinct from timed events", () => {
    expect(scheduleState(item({ allDay: true }), now)).toBe("all_day");
  });

  it("only calls an event current when it has not ended", () => {
    expect(
      scheduleState(
        item({
          startsAt: new Date("2026-09-14T08:00:00.000Z"),
          endsAt: new Date("2026-09-14T10:00:00.000Z"),
        }),
        now,
      ),
    ).toBe("now");
    expect(
      scheduleState(
        item({ startsAt: new Date("2026-09-14T08:00:00.000Z"), endsAt: null }),
        now,
      ),
    ).toBe("started");
  });
});
