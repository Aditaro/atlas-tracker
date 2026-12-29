import Link from "next/link";

import { Card, CardHeader } from "@/components/ui/card";
import { shortDate } from "@/lib/dates";
import type { ScheduleEvent } from "@/lib/queries/calendar";

/** A short planning strip; the month grid remains the primary calendar tool. */
export function UpcomingEvents({ events, today }: { events: ScheduleEvent[]; today: string }) {
  if (events.length === 0) return null;

  return (
    <Card className="mt-3">
      <CardHeader title="Coming up" action={<Link href="/calendar" className="tap text-xs text-accent hover:underline">Calendar</Link>} />
      <ul className="divide-y divide-border">
        {events.map((event) => (
          <li key={event.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1 truncate text-sm">{event.title}</span>
            <span className="shrink-0 text-xs text-text-muted">
              {shortDate(event.date, { relativeTo: today })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
