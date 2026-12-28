import { notFound } from "next/navigation";
import { ActButton } from "@/components/ui/act-button";
import { EventForm } from "@/components/calendar/event-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getEvent, getEventPhotos } from "@/lib/queries/calendar";
import { EventPhotos } from "@/components/calendar/event-photos";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Event" };

/**
 * An event is small enough that its detail view IS its edit form — the same
 * call as a transaction. There is nothing to read about "Dentist, 10:30" that
 * the fields do not already say.
 */
export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  // A mistyped URL is a 404, not a 500 from a uuid cast.
  if (!isUuid(id)) notFound();

  const event = await getEvent(user.id, id, user.timezone);
  if (!event) notFound();
  const photos = await getEventPhotos(user.id, event.id);

  return (
    <div>
      <ModuleHeader
        module="events"
        title={event.title}
        back={{ href: "/calendar", label: "Calendar" }}
      />
      <EventForm
        today={userToday(user.timezone)}
        initial={{
          id: event.id,
          title: event.title,
          description: event.description ?? "",
          date: event.date,
          startTime: event.allDay ? "" : event.startTime,
          endTime: event.allDay ? "" : (event.endTime ?? ""),
          kind: event.kind,
          location: event.location ?? "",
          withWhom: event.withWhom ?? "",
          rating: event.rating,
        }}
      />
      <EventPhotos eventId={event.id} photos={photos} />
      <div className="mt-6"><ActButton url={`/api/events/${event.id}`} method="DELETE" goTo="/calendar" ask={`Delete “${event.title}”?`} preview={event.description} aria-label={`Delete ${event.title}`}>Delete</ActButton></div>
    </div>
  );
}
