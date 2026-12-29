import Link from "next/link";
import { CardHeader } from "@/components/ui/card";
import { DayMark, Row, Rows } from "@/components/ui/rows";
import { SectionBoundary, SectionUnavailable } from "@/components/ui/section-boundary";
import { shortDate, weekdayTitle, type DateString } from "@/lib/dates";
import type { getSpecialDays, ScheduleEvent } from "@/lib/queries/calendar";

/** The day a thing falls on, as its marker: the number, and the month under it. */
export const MonthMark = ({ date }: { date: DateString }) => <DayMark day={Number(date.slice(8))} weekday={shortDate(date).split(" ")[1]} />;

function UpcomingEvents({ events, today }: { events: ScheduleEvent[]; today: string }) {
  return (
    <Rows>
      {events.map((event) => {
        const day = event.date === today ? "Today" : weekdayTitle(event.date);
        return <Row key={event.id} href={`/calendar/${event.id}`} lead={<MonthMark date={event.date} />} title={event.title} detail={event.allDay ? day : `${day}, ${event.startTime}`} />;
      })}
    </Rows>
  );
}

/** The next few events, then birthdays and anniversaries. Null is a list that failed to load. */
export function ComingUp({ events, days, today }: { events: ScheduleEvent[] | null; days: Awaited<ReturnType<typeof getSpecialDays>> | null; today: string }) {
  return (
    <section aria-label="Coming up">
      <CardHeader title="Coming up" />
      {days === null ? <SectionUnavailable name="Birthdays and anniversaries" /> : null}
      {events === null ? <SectionUnavailable name="Coming up" /> : null}
      {events?.length ? <SectionBoundary name="Coming up"><UpcomingEvents events={events} today={today} /></SectionBoundary> : null}
      {days?.length ? (
        <Rows className={events?.length ? "border-t border-border" : undefined}>
          {days.map((r) => <Row key={r.id} lead={<MonthMark date={r.date} />} title={r.name} detail={`${r.kind === "birthday" ? "Birthday" : "Anniversary"}${r.turns ? `, ${r.turns}` : ""}`} end={<span className="text-[0.8125rem] font-normal text-text-muted">{r.inDays === 0 ? "Today" : r.inDays === 1 ? "Tomorrow" : `In ${r.inDays} days`}</span>} />)}
        </Rows>
      ) : null}
      {events?.length || days?.length || !events || !days ? null : <p className="py-2 text-[0.9375rem] text-text-muted">Nothing in the next few days.</p>}
      <Link href="/calendar/special" className="mt-1 -mb-2 inline-flex min-h-11 items-center text-[0.9375rem] text-accent hover:underline">Birthdays &amp; anniversaries</Link>
    </section>
  );
}
