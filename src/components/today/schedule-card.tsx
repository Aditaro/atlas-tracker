import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";

import { CardHeader } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
import { scheduleStateLabel } from "@/lib/calendar/schedule";
import type { ScheduleEvent } from "@/lib/queries/calendar";

/** Rendered only when something is on today's explicit-event schedule. */
export function ScheduleCard({ events }: { events: ScheduleEvent[] }) {
  if (events.length === 0) return null;
  const now = new Date();

  return (
    <section aria-label="Schedule">
      <CardHeader
        title="Schedule"
        icon={CalendarDays}
        accent="life"
        action={<Link href="/calendar/new" className="tap inline-flex items-center gap-1 text-[0.8125rem] text-accent hover:underline"><Plus className="size-3.5" aria-hidden />Event</Link>}
      />
      <Rows>{events.map((event) => <Row key={event.id} href={`/calendar/${event.id}`} title={event.title} end={scheduleStateLabel(event, now)} />)}</Rows>
      <Link href="/calendar" className="inline-flex min-h-11 items-center text-[0.8125rem] text-accent hover:underline">See calendar</Link>
    </section>
  );
}
