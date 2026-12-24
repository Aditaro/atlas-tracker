"use client";

import Link from "next/link";
import { Children, useMemo, useState } from "react";
import { FAMILIES, FAMILY_ORDER, type FamilyKey } from "@/config/modules";
import { Check } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SectionUnavailable } from "@/components/ui/section-boundary";
import {
  byDate,
  familyCounts,
  formatValue,
  monthGrid,
  weekdayInitials,
} from "@/lib/calendar/month";
import { hrefForItem, SOURCE_NOUNS } from "@/lib/calendar/links";
import type { CalendarEntry } from "@/lib/queries/calendar";
import type { PlannedItem } from "@/lib/queries/planned";
import { formatMoney } from "@/lib/money";
import { shortDate, weekdayName } from "@/lib/dates";

/**
 * A month, and the day you tapped.
 *
 * The whole month's entries arrive with the page, so selecting a day is
 * instant rather than a round trip. A calendar you have to wait for after
 * every tap is one you stop tapping.
 *
 * Days are marked with a dot per FAMILY rather than per module — "did I do
 * anything for my body that day" is the question a month grid can answer at a
 * glance, and six hues is the most a 44px cell can carry.
 */
export function MonthView({
  entries,
  planned,
  month,
  today,
  currency,
}: {
  entries: CalendarEntry[] | null;
  planned: PlannedItem[] | null;
  month: string;
  today: string;
  currency: string;
}) {
  // Land on today when it is in view, so the screen opens on the day you are
  // actually living in rather than the 1st.
  const defaultDay = (forMonth: string) =>
    today.slice(0, 7) === forMonth.slice(0, 7) ? today : forMonth;

  const [selected, setSelected] = useState<string>(() => defaultDay(month));

  /*
   * Month navigation is a soft nav, so React keeps this component mounted and
   * the state survives. Without this the grid redraws as October while the
   * panel underneath still reads "Tue 15 Sep — nothing on that day", and no
   * cell in the grid is highlighted.
   *
   * React's documented adjust-during-render pattern rather than an effect,
   * matching NumberField in the food form.
   */
  const [lastMonth, setLastMonth] = useState(month);
  if (lastMonth !== month) {
    setLastMonth(month);
    setSelected(defaultDay(month));
  }
  const [hidden, setHidden] = useState<Set<FamilyKey>>(new Set());

  const visible = useMemo(
    () => (entries ?? []).filter((entry) => !hidden.has(entry.family)),
    [entries, hidden],
  );
  const grouped = useMemo(() => byDate(visible), [visible]);
  const weeks = useMemo(() => monthGrid(month), [month]);

  const present = useMemo(() => {
    const families = new Set<FamilyKey>();
    for (const entry of [...(entries ?? []), ...(planned ?? [])]) families.add(entry.family);
    return FAMILY_ORDER.filter((family) => families.has(family));
  }, [entries, planned]);

  const dayEntries = grouped.get(selected) ?? [];
  const dayPlanned = (planned ?? []).filter((p) => p.date === selected && !hidden.has(p.family));
  const birthdays = dayPlanned.filter((p) => p.part === "event");
  // By the clock first, then what's still to do, then what's done.
  const plan = dayPlanned.filter((p) => p.part === "plan").sort((a, b) => (a.time ?? "~").localeCompare(b.time ?? "~") || Number(a.state === "done") - Number(b.state === "done"));
  const events = dayEntries.filter((e) => e.source === "event");
  const shown = new Set(plan.map((p) => p.key));
  // A ticked habit is already up there with its tick; don't say it twice.
  const others = dayEntries.filter((e) => e.source !== "event" && !shown.has(e.source === "habit_log" ? `habit:${e.parentId}` : e.source === "challenge_day" ? `challenge:${e.parentId}` : `${e.source}:${e.sourceId}`));

  function toggleFamily(family: FamilyKey) {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(family)) next.delete(family);
      else next.add(family);
      return next;
    });
  }

  return (
    <div className="mt-4 space-y-3">
      {present.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {present.map((family) => {
            const off = hidden.has(family);
            return (
              <button
                key={family}
                type="button"
                onClick={() => toggleFamily(family)}
                aria-pressed={!off}
                className={
                  off
                    ? "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 text-xs text-text-muted"
                    : "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-3 px-2.5 text-xs font-medium"
                }
              >
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{
                    background: off
                      ? "var(--border-strong)"
                      : `var(--f-${FAMILIES[family].token})`,
                  }}
                />
                {FAMILIES[family].label}
              </button>
            );
          })}
        </div>
      ) : null}

      <Card className="px-2 py-3">
        <div className="grid grid-cols-7 gap-0.5">
          {weekdayInitials().map((initial, i) => (
            <span
              key={i}
              aria-hidden
              className="pb-1 text-center text-[11px] font-medium text-text-muted"
            >
              {initial}
            </span>
          ))}

          {weeks.flat().map((day) => {
            const counts = familyCounts(
              grouped.get(day.date) ?? [],
              FAMILY_ORDER,
            );
            const isToday = day.date === today;
            const isSelected = day.date === selected;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelected(day.date)}
                aria-pressed={isSelected}
                aria-label={`${shortDate(day.date, { relativeTo: today })}, ${entries === null ? "entries unavailable" : counts.length === 0 ? "nothing" : `${(grouped.get(day.date) ?? []).length} entries`}`}
                className={[
                  "flex min-h-12 flex-col items-center gap-1 rounded-lg py-1.5",
                  isSelected ? "bg-surface-3" : "hover:bg-surface-2",
                  day.inMonth ? "" : "opacity-35",
                ].join(" ")}
              >
                <span
                  data-numeric
                  className={
                    isToday
                      ? "grid size-6 place-items-center rounded-full bg-accent text-xs font-bold text-accent-ink"
                      : "grid size-6 place-items-center text-xs"
                  }
                >
                  {Number(day.date.slice(8))}
                </span>
                <span className="flex h-1.5 items-center gap-[3px]">
                  {counts.slice(0, 4).map(({ family }) => (
                    <span
                      key={family}
                      aria-hidden
                      className="size-1.5 rounded-full"
                      style={{ background: `var(--f-${FAMILIES[family].token})` }}
                    />
                  ))}
                  {counts.length > 4 ? (
                    <span
                      aria-hidden
                      className="text-[8px] leading-none text-text-muted"
                    >
                      +
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card>
        <header className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold">
            {selected === today
              ? "Today"
              : `${capitalise(weekdayName(selected))} ${shortDate(selected, { relativeTo: today })}`}
          </h2>
          <span className="flex shrink-0 items-baseline gap-3">
            {/*
              Carries the day you are looking at, so adding to a day you tapped
              does not silently start on today's date.
            */}
            <Link
              href={`/calendar/new?date=${selected}`}
              className="-my-3 inline-flex min-h-11 items-center text-sm text-accent hover:underline"
            >
              Add event
            </Link>
          </span>
        </header>

        <DayPart title="Events" empty="No events.">
          {entries === null ? <SectionUnavailable name="Calendar entries" /> : null}
          {birthdays.length ? <PlannedList items={birthdays} /> : null}
          {events.length ? <EntryList entries={events} currency={currency} /> : null}
        </DayPart>
        <DayPart title="Planned" note={plan.length ? `${plan.filter((p) => p.state === "done").length} of ${plan.length} done` : undefined} empty={hidden.size ? "Nothing planned in what you're showing." : "Nothing planned."}>
          {planned === null ? <SectionUnavailable name="Plans" /> : null}
          {plan.length ? <PlannedList items={plan} /> : null}
        </DayPart>
        {others.length ? (
          <details key={selected} open={selected < today} className="mt-4 border-t border-border pt-1">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-text-secondary">Also logged ({others.length})</summary>
            <EntryList entries={others} currency={currency} />
          </details>
        ) : null}
      </Card>
    </div>
  );
}

/** One half of the day. Always there, so an empty half says so instead of vanishing. */
function DayPart({ title, note, empty, children }: { title: string; note?: string; empty: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-4 first-of-type:mt-0">
      <h3 className="flex items-baseline justify-between gap-2 text-sm font-semibold text-text-secondary">{title}{note ? <span data-numeric className="text-xs font-normal text-text-muted">{note}</span> : null}</h3>
      {Children.toArray(children).length ? children : <p className="py-2 text-sm text-text-muted">{empty}</p>}
    </section>
  );
}

function PlannedList({ items }: { items: PlannedItem[] }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.key}>
          <Link href={item.href} className="-mx-1 flex min-h-12 items-center gap-3 rounded-lg px-1 py-2 hover:bg-surface-2">
            <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full border-2" style={{ borderColor: `var(--f-${FAMILIES[item.family].token})`, background: item.state === "done" ? `var(--f-${FAMILIES[item.family].token})` : undefined }}>
              {item.state === "done" ? <Check className="size-3 text-surface" strokeWidth={3.5} /> : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm ${item.state === "done" ? "text-text-secondary" : ""}`}>{item.title}</span>
              <span className="block truncate text-xs text-text-muted">{item.detail}</span>
            </span>
            <span data-numeric className="shrink-0 text-xs text-text-muted">{item.state === "done" ? "Done" : item.state === "missed" ? "Not done" : item.time}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function EntryList({ entries, currency }: { entries: CalendarEntry[]; currency: string }) {
  return (
          <ul className="divide-y divide-border">
            {entries.map((entry) => {
              const href = hrefForItem(
                entry.source,
                entry.sourceId,
                entry.parentId,
              );
              const body = (
                <>
                  {/*
                    The FAMILY's hue, not the entity's own. Rows carry a colour
                    of their own — a habit's, a series' — and using it here
                    made a Body measurement show up blue while the Body chip
                    directly above it was orange. A legend that does not hold
                    is worse than no legend.
                  */}
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      background: `var(--f-${FAMILIES[entry.family].token})`,
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{entry.title}</span>
                    {/*
                      A challenge day's value IS its day index, which the
                      subtitle already says. Printing "Day 42 … 42" is noise.
                    */}
                    <span className="block truncate text-xs text-text-muted">
                      {SOURCE_NOUNS[entry.source]}
                      {entry.subtitle ? ` · ${entry.subtitle}` : ""}
                    </span>
                  </span>
                  {entry.amountMinor !== null ? (
                    <span
                      data-numeric
                      className="shrink-0 text-sm text-text-secondary"
                    >
                      {formatMoney(entry.amountMinor, { currency })}
                    </span>
                  ) : entry.value && entry.source !== "challenge_day" ? (
                    <span
                      data-numeric
                      className="shrink-0 text-sm text-text-secondary"
                    >
                      {formatValue(entry.value)}
                    </span>
                  ) : null}
                </>
              );

              return (
                <li key={`${entry.source}-${entry.sourceId}`}>
                  {href ? (
                    <Link
                      href={href}
                      className="-mx-1 flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-surface-2"
                    >
                      {body}
                    </Link>
                  ) : (
                    <span className="flex items-center gap-3 px-1 py-2.5">
                      {body}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
  );
}

const capitalise = (word: string) => word[0].toUpperCase() + word.slice(1);
