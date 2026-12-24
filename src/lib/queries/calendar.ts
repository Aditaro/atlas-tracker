import "server-only";

import { and, asc, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { calendarItems, eventPhotos, events, specialDays } from "@/db/schema";
import { CALENDAR_SOURCE_TO_FAMILY, type FamilyKey } from "@/config/modules";
import type { DateString } from "@/lib/dates";
import { instantIn } from "@/lib/calendar/instant";
import { gridRange } from "@/lib/calendar/month";
import { addDays } from "@/lib/dates";
import type { CalendarSource } from "@/lib/calendar/links";
import { upcoming } from "@/lib/special-days";

/** Everything the calendar reads. One query for a whole month grid. */

export type CalendarEntry = {
  source: CalendarSource;
  sourceId: string;
  parentId: string | null;
  family: FamilyKey;
  title: string;
  subtitle: string | null;
  date: DateString;
  startsAt: Date | null;
  allDay: boolean;
  amountMinor: number | null;
  value: string | null;
  status: string | null;
  color: string | null;
};

/**
 * Every dated thing in the window, in one read of the union view.
 *
 * The window is the GRID's range, not the month's: querying the month alone
 * leaves the leading and trailing cells empty, and an empty cell reads as
 * "nothing happened" rather than "not loaded".
 */
export async function getCalendarMonth(
  userId: string,
  month: DateString,
): Promise<CalendarEntry[]> {
  const { from, to } = gridRange(month);

  const rows = await db
    .select({
      source: calendarItems.source,
      sourceId: calendarItems.sourceId,
      parentId: calendarItems.parentId,
      title: calendarItems.title,
      subtitle: calendarItems.subtitle,
      date: calendarItems.date,
      startsAt: calendarItems.startsAt,
      allDay: calendarItems.allDay,
      amountMinor: calendarItems.amountMinor,
      value: calendarItems.value,
      status: calendarItems.status,
      color: calendarItems.color,
    })
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.userId, userId),
        gte(calendarItems.date, from),
        lte(calendarItems.date, to),
      ),
    )
    /*
     * Within a day: anything carrying an instant sorts chronologically, and
     * the sources that only ever have a day — habit logs, transactions, food —
     * fall to the end alphabetically, because Postgres sorts NULLS LAST here.
     *
     * That puts an all-day event at the top of its day rather than the bottom,
     * since the writer stores it at local midnight. That is the order a
     * calendar should read in, but it is a consequence of the storage rather
     * than something this clause asks for — worth knowing before changing how
     * all-day events are written.
     */
    .orderBy(asc(calendarItems.date), asc(calendarItems.startsAt), asc(calendarItems.title));

  return rows.map((row) => ({
    ...row,
    source: row.source as CalendarSource,
    family: CALENDAR_SOURCE_TO_FAMILY[row.source] ?? "life",
  }));
}

export type EventRow = {
  id: string;
  title: string;
  description: string | null;
  allDay: boolean;
  kind: "milestone" | "event" | "reminder";
  location: string | null;
  withWhom: string | null;
  rating: number | null;
  /** The wall-clock day and times it was entered as, in the user's zone. */
  date: DateString;
  startTime: string;
  endTime: string | null;
};

export type ScheduleEvent = {
  id: string;
  title: string;
  allDay: boolean;
  /** Wall-clock values in the account timezone, never reconstructed in JS. */
  date: DateString;
  startTime: string;
  startsAt: Date;
  endsAt: Date | null;
  kind: "milestone" | "event" | "reminder";
};

/**
 * Explicit events are the schedule. The calendar union is intentionally not
 * used here: it also contains historical logs and completed work, which would
 * make an agenda claim that something is still ahead when it is not.
 */
export async function getScheduleEvents(
  userId: string,
  timezone: string,
  from: DateString,
  throughExclusive: DateString,
  limit: number,
): Promise<ScheduleEvent[]> {
  const start = instantIn(timezone, from, "00:00") as unknown as Date;
  const end = instantIn(timezone, throughExclusive, "00:00") as unknown as Date;

  return db
    .select({
      id: events.id,
      title: events.title,
      allDay: events.allDay,
      date: sql<string>`to_char(${events.startsAt} AT TIME ZONE ${timezone}, 'YYYY-MM-DD')`,
      startTime: sql<string>`to_char(${events.startsAt} AT TIME ZONE ${timezone}, 'HH24:MI')`,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      kind: events.kind,
    })
    .from(events)
    .where(
      and(
        eq(events.userId, userId),
        gte(events.startsAt, start),
        lt(events.startsAt, end),
      ),
    )
    .orderBy(desc(events.allDay), asc(events.startsAt), asc(events.title))
    .limit(Math.max(1, Math.min(Math.floor(limit), 12)));
}

/** At most three events for the small Today schedule card. */
export function getTodayScheduleEvents(
  userId: string,
  timezone: string,
  today: DateString,
) {
  return getScheduleEvents(userId, timezone, today, addDays(today, 1), 3);
}

/**
 * One event, read back as the wall clock rather than the instant.
 *
 * The conversion happens in Postgres, in the user's own zone, for the same
 * reason the write does: it owns the tz database. Reconstructing "19:00" from
 * a UTC instant in JavaScript means doing DST by hand, and the day that breaks
 * is the day the clocks change.
 */
export async function getEvent(
  userId: string,
  id: string,
  timezone: string,
): Promise<EventRow | null> {
  const [row] = await db
    .select({
      id: events.id,
      title: events.title,
      description: events.description,
      allDay: events.allDay,
      kind: events.kind,
      location: events.location,
      withWhom: events.withWhom,
      rating: events.rating,
      date: sql<string>`to_char(${events.startsAt} AT TIME ZONE ${timezone}, 'YYYY-MM-DD')`,
      startTime: sql<string>`to_char(${events.startsAt} AT TIME ZONE ${timezone}, 'HH24:MI')`,
      endTime: sql<string | null>`to_char(${events.endsAt} AT TIME ZONE ${timezone}, 'HH24:MI')`,
    })
    .from(events)
    .where(and(eq(events.id, id), eq(events.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** An event's photos, in the order they were added. */
export async function getEventPhotos(userId: string, eventId: string) {
  return db.select({ id: eventPhotos.id, fileId: eventPhotos.fileId }).from(eventPhotos)
    .innerJoin(events, eq(events.id, eventPhotos.eventId))
    .where(and(eq(eventPhotos.eventId, eventId), eq(events.userId, userId))).orderBy(asc(eventPhotos.createdAt));
}

/** Birthdays and anniversaries with their next date, soonest first. */
export async function getSpecialDays(userId: string, today: DateString) {
  const rows = await db.select().from(specialDays).where(eq(specialDays.userId, userId));
  return rows.map((r) => ({ ...r, ...upcoming(r, today) })).sort((a, b) => a.inDays - b.inDays);
}
