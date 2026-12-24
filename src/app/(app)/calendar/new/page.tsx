import { EventForm } from "@/components/calendar/event-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isValidDateString } from "@/lib/dates";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "New event" };

export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const params = await searchParams;

  // `?date=` lets the calendar hand over the day you were looking at, so
  // adding to a day you tapped doesn't start on today's date.
  const raw = Array.isArray(params.date) ? params.date[0] : params.date;
  const date = raw && isValidDateString(raw) ? raw : today;

  return (
    <div>
      <ModuleHeader
        module="events"
        title="New event"
        back={{ href: "/calendar", label: "Calendar" }}
      />
      <EventForm today={today} initial={{ date }} />
    </div>
  );
}
