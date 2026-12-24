import type { ScheduleEvent } from "@/lib/queries/calendar";

export type ScheduleState = "all_day" | "now" | "started" | "next";

/** Classify an event without pretending a no-end-time event is ongoing. */
export function scheduleState(event: ScheduleEvent, now: Date): ScheduleState {
  if (event.allDay) return "all_day";
  if (event.startsAt > now) return "next";
  if (event.endsAt && event.endsAt > now) return "now";
  return "started";
}

export function scheduleStateLabel(event: ScheduleEvent, now: Date): string {
  switch (scheduleState(event, now)) {
    case "all_day":
      return "All day";
    case "now":
      return "Now";
    case "started":
      return "Started";
    case "next":
      return event.startTime;
  }
}
