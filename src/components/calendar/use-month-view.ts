"use client";

import { useMemo, useState } from "react";
import { FAMILY_ORDER, type FamilyKey } from "@/config/modules";
import { byDate, monthGrid } from "@/lib/calendar/month";
import type { CalendarEntry } from "@/lib/queries/calendar";
import type { PlannedItem } from "@/lib/queries/planned";

/** Which day is open, which families are showing, and what that day holds. */
export function useMonthView({ entries, planned, month, today }: {
  entries: CalendarEntry[] | null;
  planned: PlannedItem[] | null;
  month: string;
  today: string;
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

  return { selected, setSelected, hidden, toggleFamily, present, grouped, weeks, birthdays, plan, events, others };
}
