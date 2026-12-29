import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";

import { Card, CardHeader } from "@/components/ui/card";
import { scheduleStateLabel } from "@/lib/calendar/schedule";
import type { ScheduleEvent } from "@/lib/queries/calendar";

/** Rendered only when something is on today's explicit-event schedule. */
export function ScheduleCard({ events }: { events: ScheduleEvent[] }) {
  if (events.length === 0) return null;
  const now = new Date();

  return (
    <Card>
      <CardHeader
        title="Schedule"
        icon={CalendarDays}
        accent="life"
        action={
          <Link href="/calendar/new" className="tap inline-flex items-center gap-1 text-xs text-accent hover:underline">
            <Plus className="size-3" />
            Event
          </Link>
        }
      />
      <ul className="divide-y divide-border">
        {events.map((event) => (
          <li key={event.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className="size-2 shrink-0 rounded-full bg-life" aria-hidden />
            <Link href={`/calendar/${event.id}`} className="min-w-0 flex-1 truncate text-sm hover:underline">
              {event.title}
            </Link>
            <span className="shrink-0 text-xs text-text-muted">
              {scheduleStateLabel(event, now)}
            </span>
          </li>
        ))}
      </ul>
      <Link href="/calendar" className="tap mt-3 inline-block text-xs text-accent hover:underline">
        See calendar
      </Link>
    </Card>
  );
}
