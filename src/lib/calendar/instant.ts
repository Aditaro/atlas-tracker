import "server-only";

import { sql } from "drizzle-orm";

/**
 * A wall-clock day and time in a named zone, as an instant.
 *
 * Postgres does the conversion because Postgres has the tz database. Computing
 * an offset in JavaScript means getting DST right by hand, and the day it goes
 * wrong is the day the clocks change — one entry a year landing on the wrong
 * date, which nobody ever traces back.
 *
 * An all-day entry is stored at LOCAL midnight, because the calendar view
 * reads `starts_at AT TIME ZONE users.timezone` to find the day. Storing UTC
 * midnight instead would put every all-day event on the previous day for
 * anyone east of Greenwich — which is everyone here.
 */
export function instantIn(timezone: string, date: string, time: string) {
  return sql`(${`${date} ${time}`}::timestamp AT TIME ZONE ${timezone})`;
}
