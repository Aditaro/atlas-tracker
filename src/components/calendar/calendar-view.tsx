"use client";

import Link from "next/link";
import { Children } from "react";
import { Cake, Check, ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { FAMILIES, MODULES, type FamilyKey } from "@/config/modules";
import { useCalendar } from "@/components/calendar/use-calendar";
import { DayOf } from "@/components/mind/by-month";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { DayDots, Meter, Row, Rows, Tile } from "@/components/ui/rows";
import { SectionUnavailable } from "@/components/ui/section-boundary";
import {
  formatValue,
  marksOf,
  weekdayInitials,
  type DayParts,
} from "@/lib/calendar/month";
import { hrefForItem, SOURCE_NOUNS, type CalendarSource } from "@/lib/calendar/links";
import type { CalendarEntry } from "@/lib/queries/calendar";
import type { PlannedItem } from "@/lib/queries/planned";
import { formatMoney } from "@/lib/money";
import { hrefOf, viewLabel, VIEWS, type View } from "@/lib/calendar/views";
import { shortDate, type DateString } from "@/lib/dates";

const Mark = ({ family, className }: { family: FamilyKey; className: string }) => <span aria-hidden className={`shrink-0 rounded-[1px] ${className}`} style={{ background: `var(--f-${FAMILIES[family].token})` }} />;

/** Your days by day, week or month. Swipe, or use the arrows, to move along. */
export function CalendarView({ entries, planned, view, date, today, weekStartsOn, currency }: {
  entries: CalendarEntry[] | null;
  planned: PlannedItem[] | null;
  view: View;
  date: DateString;
  today: DateString;
  weekStartsOn: number;
  currency: string;
}) {
  const { selected, open, move, swipe, hidden, toggleFamily, present, days, from, covers, here } = useCalendar({ entries, planned, view, date, today, weekStartsOn });
  const day = days.get(selected)!, { events, birthdays, plan, others } = day, done = plan.filter((p) => p.state === "done").length;
  const label = viewLabel(view, selected, today, weekStartsOn);

  return (
    <div {...swipe}>
      <nav aria-label="View" className="segs mt-3">
        {(Object.keys(VIEWS) as View[]).map((v) => <Link key={v} href={hrefOf(v, selected)} aria-current={v === view ? "page" : undefined}>{VIEWS[v]}</Link>)}
      </nav>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button type="button" onClick={() => move(-1)} aria-label={`Previous ${view}`} className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronLeft className="size-5" /></button>
        <div className="flex min-w-0 flex-wrap items-center justify-center gap-x-3">
          <h2 aria-live="polite" className="font-display text-xl font-bold">{label}</h2>
          {here ? null : <button type="button" onClick={() => open(today)} className="press min-h-11 rounded-full border border-border px-3 text-[0.8125rem] text-accent">{view === "day" ? "Today" : `This ${view}`}</button>}
        </div>
        <button type="button" onClick={() => move(1)} aria-label={`Next ${view}`} className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronRight className="size-5" /></button>
      </div>

      {view === "week" ? null : (
        <Card className="cut-card mt-2 px-2 py-4">
          <div key={from} className="page-in grid grid-cols-7">
            {weekdayInitials(weekStartsOn).map((initial, i) => <span key={i} aria-hidden className="pb-1 text-center text-xs text-text-muted">{initial}</span>)}
            {[...days.values()].map((parts) => {
              const d = parts.date, inMonth = covers(d), isSelected = d === selected, count = parts.events.length + parts.birthdays.length + parts.plan.length + parts.others.length;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => open(d)}
                  aria-pressed={isSelected}
                  aria-label={`${shortDate(d, { relativeTo: today })}, ${entries === null ? "entries unavailable" : count === 0 ? "nothing" : `${count} ${count === 1 ? "thing" : "things"}`}`}
                  className={`press flex min-h-13 flex-col items-center gap-1 rounded-card border py-1.5 ${isSelected ? "border-accent bg-surface-3" : "border-transparent"} ${inMonth ? "" : "text-text-muted"}`}
                >
                  <span data-numeric className={`grid size-7 place-items-center text-[0.9375rem] ${d === today ? "rounded-full bg-accent font-bold text-accent-ink" : isSelected ? "font-bold" : ""}`}>{Number(d.slice(8))}</span>
                  {/* One mark for each area of life, always in the same order. */}
                  <span className={`flex h-1.5 gap-[2px] ${inMonth ? "" : "opacity-50"}`}>{marksOf(parts).map((family) => <Mark key={family} family={family} className="h-1.5 w-1" />)}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {present.length > 1 ? (
        <div role="group" aria-label="Show" className="mt-3 flex flex-wrap gap-2">
          {present.map((family) => {
            const on = !hidden.has(family);
            return (
              <button key={family} type="button" onClick={() => toggleFamily(family)} aria-pressed={on} className={chip(on)}>
                <span aria-hidden className="h-3 w-1.5 rounded-[1px]" style={{ background: on ? `var(--f-${FAMILIES[family].token})` : "var(--border-strong)" }} />
                {FAMILIES[family].label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div key={view === "week" ? from : selected} className="panels page-in mt-4">
        {view === "week" ? (
          <section aria-label="Week">
            {entries === null || planned === null ? <SectionUnavailable name="Some of this week" /> : null}
            <Rows className="-my-2">{[...days.values()].map((d) => <WeekDay key={d.date} day={d} today={today} />)}</Rows>
          </section>
        ) : (
          <section>
            {/* The link carries the day you are looking at, so adding to it does not start on today's date. */}
            <CardHeader title={viewLabel("day", selected, today, weekStartsOn)} action={<Link href={`/calendar/new?date=${selected}`} className="tap shrink-0 text-[0.8125rem] text-accent hover:underline">Add event</Link>} />
            <DayPart title="Events" empty="No events.">
              {entries === null ? <SectionUnavailable name="Calendar entries" /> : null}
              {birthdays.length ? <Rows>{birthdays.map((b) => <Row key={b.key} href={b.href} lead={<Tile icon={Cake} family="life" />} title={b.title} detail={b.detail} />)}</Rows> : null}
              {events.length ? <EntryList entries={events} currency={currency} /> : null}
            </DayPart>
            <DayPart title="Planned" note={plan.length ? `${done} of ${plan.length} done` : undefined} empty={hidden.size ? "Nothing planned in what you're showing." : "Nothing planned."}>
              {planned === null ? <SectionUnavailable name="Plans" /> : null}
              {plan.length ? <div className="-mx-1 pt-2 pb-1"><Meter filled={done} of={plan.length} label="Planned things done" className="bg-habits" /></div> : null}
              {plan.length ? <PlannedList items={plan} /> : null}
            </DayPart>
            {others.length ? (
              <details open={view === "day" || selected < today} className="mt-4 -mb-2">
                <summary className="flex min-h-11 cursor-pointer items-center text-[0.9375rem] font-semibold text-text-secondary">Also logged ({others.length})</summary>
                <EntryList entries={others} currency={currency} />
              </details>
            ) : null}
          </section>
        )}
      </div>
    </div>
  );
}

/** What stands at the end of something planned: how it went, or when it is. */
const endOf = (p: PlannedItem) => (p.state === "done" ? "Done" : p.state === "missed" ? "Not done" : p.time);

const SHOWN = 4;
/** A day in the week: what it holds by name, and its habits as one line of marks. Tap it to open the day. */
function WeekDay({ day, today }: { day: DayParts; today: DateString }) {
  const { date, birthdays, events, plan, others } = day;
  const habits = plan.filter((p) => p.family === "habits"), kept = habits.filter((p) => p.state === "done").length;
  const named = [
    ...birthdays.map((b) => ({ key: b.key, family: b.family, title: b.title, end: b.detail, done: false })),
    ...events.map((e) => ({ key: e.sourceId, family: e.family, title: e.title, end: e.time, done: false })),
    ...plan.filter((p) => p.family !== "habits").map((p) => ({ key: p.key, family: p.family, title: p.title, end: endOf(p), done: p.state === "done" })),
  ];
  return (
    <li>
      <Link href={hrefOf("day", date)} aria-current={date === today ? "date" : undefined} className="press flex min-h-16 items-start gap-3 py-3">
        <span className={`contents ${date === today ? "text-accent" : ""}`}><DayOf date={date} /></span>
        <span className="min-w-0 flex-1 space-y-1.5">
          {named.slice(0, SHOWN).map((item) => (
            <span key={item.key} className="flex items-center gap-2 text-[0.9375rem]">
              <Mark family={item.family} className="h-4 w-1" />
              <span className={`min-w-0 flex-1 truncate ${item.done ? "text-text-muted" : "font-medium"}`}>{item.title}</span>
              {item.end ? quiet(item.end) : null}
            </span>
          ))}
          {named.length > SHOWN ? <span className="block text-[0.8125rem] text-text-muted">and {named.length - SHOWN} more</span> : null}
          {habits.length ? (
            <span className="flex items-center justify-between gap-2 text-[0.8125rem] text-text-muted">
              {date > today ? null : <DayDots days={habits.slice(0, 12).map((p) => (p.state === "open" ? "off" : p.state))} label="Habits and challenges" />}
              {date > today ? `${habits.length} ${habits.length === 1 ? "habit" : "habits"}` : `${kept} of ${habits.length} habits`}
            </span>
          ) : null}
          {others.length ? <span className="block text-[0.8125rem] text-text-muted">{others.length} {others.length === 1 ? "other thing" : "other things"} logged</span> : null}
          {named.length || habits.length || others.length ? null : <span className="flex min-h-9 items-center text-[0.9375rem] text-text-muted">Nothing planned</span>}
        </span>
      </Link>
    </li>
  );
}

/** One half of the day. Always there, so an empty half says so instead of vanishing. */
function DayPart({ title, note, empty, children }: { title: string; note?: string; empty: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-4 first-of-type:mt-1">
      <h3 className="flex items-baseline justify-between gap-2 text-[0.9375rem] font-semibold text-text-secondary">{title}{note ? <span data-numeric className="font-sans text-[0.8125rem] font-normal text-text-muted">{note}</span> : null}</h3>
      {Children.toArray(children).length ? children : <p className="py-2 text-[0.9375rem] text-text-muted">{empty}</p>}
    </section>
  );
}

const quiet = (words: React.ReactNode) => <span className="text-[0.8125rem] font-normal text-text-muted">{words}</span>;

function PlannedList({ items }: { items: PlannedItem[] }) {
  return (
    <Rows>
      {items.map((item) => {
        const done = item.state === "done", color = `var(--f-${FAMILIES[item.family].token})`;
        return (
          <Row
            key={item.key} href={item.href} title={item.title} detail={item.detail}
            lead={<span aria-hidden className="mx-2 grid size-6 shrink-0 place-items-center rounded-full border-2" style={{ borderColor: color, background: done ? color : undefined }}>{done ? <Check className="size-3.5 text-bg" strokeWidth={3.5} /> : null}</span>}
            end={quiet(endOf(item))}
          />
        );
      })}
    </Rows>
  );
}

const ICONS: Record<CalendarSource, React.ComponentType<{ className?: string }>> = {
  event: MODULES.events.icon, task: MODULES.tasks.icon, habit_log: MODULES.habits.icon, transaction: MODULES.finance.icon, workout: MODULES.fitness.icon,
  note: MODULES.notes.icon, challenge_day: Flame, metric_point: MODULES.metrics.icon, food_entry: MODULES.food.icon, study_session: MODULES.study.icon,
};

/** What was logged. The tile takes the area's colour, never the habit's own, so it matches the marks above. */
function EntryList({ entries, currency }: { entries: CalendarEntry[]; currency: string }) {
  return (
    <Rows>
      {entries.map((entry) => (
        <Row
          key={`${entry.source}-${entry.sourceId}`}
          href={hrefForItem(entry.source, entry.sourceId, entry.parentId) ?? undefined}
          lead={<Tile icon={ICONS[entry.source]} family={FAMILIES[entry.family].token} />}
          title={entry.title}
          detail={`${SOURCE_NOUNS[entry.source]}${entry.subtitle ? `, ${entry.subtitle}` : ""}${entry.time ? ` at ${entry.time}` : ""}`}
          // A challenge day's value is its day number, which the line below its name already says.
          end={entry.amountMinor !== null ? formatMoney(entry.amountMinor, { currency }) : entry.value && entry.source !== "challenge_day" ? formatValue(entry.value) : null}
        />
      ))}
    </Rows>
  );
}
