import { getPlanned } from "@/lib/queries/planned";
import Link from "next/link";
import { Plus } from "lucide-react";
import { CalendarView } from "@/components/calendar/calendar-view";
import { ComingUp } from "@/components/calendar/upcoming-events";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { SectionBoundary } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import { addDays } from "@/lib/dates";
import { rangeOf, readView } from "@/lib/calendar/views";
import { getCalendarEntries, getScheduleEvents, getSpecialDays } from "@/lib/queries/calendar";
import { getUserPreferences } from "@/lib/queries/settings";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Calendar" };

/** Every module's dated things, by day, week or month. Days to come are worth visiting too: that is where plans live. */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [{ view, date }, { weekStartsOn }] = await Promise.all([searchParams.then((params) => readView(params, today)), getUserPreferences(user.id)]);
  const range = rangeOf(view, date, weekStartsOn);

  const [soon, entries, upcoming, planned] = await Promise.all([
    // A week already lists its own.
    view === "week" ? null : settle("special-days", getSpecialDays(user.id, today).then((rows) => rows.filter((r) => r.inDays <= 14).slice(0, 5))),
    settle("calendar-entries", getCalendarEntries(user.id, user.timezone, range)),
    view === "week" ? null : settle("upcoming-events", getScheduleEvents(user.id, user.timezone, today, addDays(today, 8), 3)),
    settle("planned", getPlanned(user.id, range, today)),
  ]);

  return (
    <div>
      <ModuleHeader
        module="events"
        title="Calendar"
        actions={<Link href="/calendar/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" />Event</Link>}
      />

      <SectionBoundary name="Calendar">
        <CalendarView entries={entries} planned={planned} view={view} date={date} today={today} weekStartsOn={weekStartsOn} currency={user.currency} />
      </SectionBoundary>

      {view === "week" ? null : <div className="panels mt-4"><ComingUp events={upcoming} days={soon} today={today} /></div>}
    </div>
  );
}
