import { getPlannedMonth } from "@/lib/queries/planned";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { MonthView } from "@/components/calendar/month-view";
import { UpcomingEvents } from "@/components/calendar/upcoming-events";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { SectionBoundary, SectionUnavailable } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import {
  addMonths,
  addDays,
  isSameMonth,
  isValidDateString,
  monthLabel,
  startOfMonth,
} from "@/lib/dates";
import { getCalendarMonth, getScheduleEvents } from "@/lib/queries/calendar";
import { userToday } from "@/lib/queries/today";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { specialDays } from "@/db/schema";
import { settle } from "@/lib/settle";
import { upcoming as specialUpcoming } from "@/lib/special-days";

export const metadata = { title: "Calendar" };

/** `?month=2026-09` — the first of that month, or today's month if absent. */
function readMonth(value: string | string[] | undefined, today: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return startOfMonth(today);
  const candidate = /^\d{4}-\d{2}$/.test(raw) ? `${raw}-01` : raw;
  return isValidDateString(candidate)
    ? startOfMonth(candidate)
    : startOfMonth(today);
}

const monthParam = (date: string) => date.slice(0, 7);

/**
 * Every module on one grid.
 *
 * Unlike Money, a future month is worth visiting here — that is where the
 * things you have planned live. Only the past is bounded, by there being
 * nothing before you started.
 */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const params = await searchParams;
  const month = readMonth(params.month, today);

  const [soon, entries, upcoming, planned] = await Promise.all([
    settle("special-days", db.select().from(specialDays).where(eq(specialDays.userId, user.id)).then((rows) =>
      rows.map((r) => ({ ...r, ...specialUpcoming(r, today) })).filter((r) => r.inDays <= 14).sort((a, b) => a.inDays - b.inDays).slice(0, 5),
    )),
    settle("calendar-month", getCalendarMonth(user.id, month)),
    settle("upcoming-events", getScheduleEvents(user.id, user.timezone, today, addDays(today, 8), 3)),
    settle("planned", getPlannedMonth(user.id, month, today)),
  ]);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="events" title="Calendar" />
        <Link
          href="/calendar/new"
          className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}
        >
          <Plus className="size-4" />
          Event
        </Link>
      </div>

      <nav
        aria-label="Month"
        className="mt-4 flex items-center justify-between gap-2"
      >
        <Link
          href={`/calendar?month=${monthParam(addMonths(month, -1))}`}
          aria-label="Previous month"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <ChevronLeft className="size-5" />
        </Link>
        <h2 className="font-display text-lg font-bold">
          {monthLabel(month, { relativeTo: today })}
        </h2>
        <Link
          href={`/calendar?month=${monthParam(addMonths(month, 1))}`}
          aria-label="Next month"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <ChevronRight className="size-5" />
        </Link>
      </nav>

      {!isSameMonth(month, today) ? (
        <div className="mt-2 text-center">
          <Link
            href="/calendar"
            className="text-xs text-text-muted hover:text-text"
          >
            Back to {monthLabel(startOfMonth(today), { relativeTo: today })}
          </Link>
        </div>
      ) : null}

      {soon === null ? <SectionUnavailable name="Birthdays and anniversaries" /> : soon.length ? (
        <SectionBoundary name="Birthdays and anniversaries">
          <section className="mt-4 rounded-card border border-border bg-surface p-4" aria-label="Birthdays and anniversaries coming up">
            <ul className="space-y-1 text-sm">
              {soon.map((r) => <li key={r.id}><strong>{r.name}</strong> <span className="text-text-muted">{r.kind}{r.turns ? ` · ${r.turns}` : ""} · {r.inDays === 0 ? "today" : r.inDays === 1 ? "tomorrow" : `in ${r.inDays} days`}</span></li>)}
            </ul>
          </section>
        </SectionBoundary>
      ) : null}
      <Link href="/calendar/special" className="mt-2 inline-block text-sm text-accent hover:underline">Birthdays &amp; anniversaries</Link>
      {upcoming ? (
        <SectionBoundary name="Coming up"><UpcomingEvents events={upcoming} today={today} /></SectionBoundary>
      ) : <SectionUnavailable name="Coming up" />}

      {/*
        The grid is drawn even for a month with nothing in it. Replacing it
        with a message leaves month navigation floating over nothing, no day to
        tap, and no way to add to a day in that month — the header link starts
        on today's date, not the one you are looking at.
      */}
      <SectionBoundary name="Calendar">
        <MonthView
          entries={entries}
          planned={planned}
          month={month}
          today={today}
          currency={user.currency}
        />
      </SectionBoundary>
    </div>
  );
}
