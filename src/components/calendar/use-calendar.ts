"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { FAMILY_ORDER, type FamilyKey } from "@/config/modules";
import { byDate, partsOf } from "@/lib/calendar/month";
import { hrefOf, rangeOf, readView, step, type View } from "@/lib/calendar/views";
import { eachDay, isSameMonth, type DateString } from "@/lib/dates";
import type { CalendarEntry } from "@/lib/queries/calendar";
import type { PlannedItem } from "@/lib/queries/planned";

/** Which day is open, which areas are showing, and what each day holds. The days arrive with the page, so opening one is instant. */
export function useCalendar({ entries, planned, view, date, today, weekStartsOn }: {
  entries: CalendarEntry[] | null;
  planned: PlannedItem[] | null;
  view: View;
  date: DateString;
  today: DateString;
  weekStartsOn: number;
}) {
  const router = useRouter();
  const { from, to } = rangeOf(view, date, weekStartsOn);
  // The address says which day is open, so Back, a refresh and a tap all agree.
  const asked = readView(Object.fromEntries(useSearchParams()), today).date;
  /** In the month, week or stretch of days that is open. The grey ends of a month are not. */
  const covers = (day: DateString) => (view === "month" ? isSameMonth(day, date) : day >= from && day <= to);
  const selected = covers(asked) ? asked : date;

  const [hidden, setHidden] = useState<Set<FamilyKey>>(new Set());

  const days = useMemo(() => {
    const logged = byDate((entries ?? []).filter((e) => !hidden.has(e.family))), plans = byDate((planned ?? []).filter((p) => !hidden.has(p.family)));
    return new Map(eachDay(from, to).map((d) => [d, partsOf(d, logged.get(d) ?? [], plans.get(d) ?? [])]));
  }, [entries, planned, hidden, from, to]);

  const present = useMemo(() => {
    const families = new Set<FamilyKey>([...(entries ?? []), ...(planned ?? [])].map((item) => item.family));
    return FAMILY_ORDER.filter((family) => families.has(family));
  }, [entries, planned]);

  /** A day that came with the page opens at once. Any other brings its own page, as does the grey end of a month. */
  function open(day: DateString) {
    if (covers(day)) window.history.replaceState(null, "", hrefOf(view, day));
    else router.push(hrefOf(view, day), { scroll: false });
  }
  const move = (by: 1 | -1) => open(step(view, selected, by, today));

  const start = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { const t = e.touches[0]; start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; },
    onTouchEnd: (e: React.TouchEvent) => {
      const was = start.current, t = e.changedTouches[0]; start.current = null;
      if (!was) return;
      const x = t.clientX - was.x, y = t.clientY - was.y;
      if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) move(x < 0 ? 1 : -1);
    },
  };
  const toggleFamily = (family: FamilyKey) => setHidden((current) => {
    const next = new Set(current);
    if (!next.delete(family)) next.add(family);
    return next;
  });

  return { selected, open, move, swipe, hidden, toggleFamily, present, days, from, covers, here: view === "day" ? selected === today : covers(today) };
}
