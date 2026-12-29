"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { todayHabitsKey, type TodayPayload } from "@/components/today/use-habits-card";
import { jsonRequest, quietRequest, SAVED_EVENT } from "@/lib/api-client";
import type { Quick } from "@/lib/queries/quick";
import type { QuickSettings } from "@/lib/quick-shared";

// Outside the sheet, so closing and opening it again can't lose or overtake a change still being saved.
let waiting: QuickSettings = {};
let saving: Promise<boolean> = Promise.resolve(true);

/** Send whatever hasn't been saved, one request at a time. A change that fails waits for the next try. */
function save() {
  saving = saving.then(async () => {
    const sent = waiting;
    if (!Object.keys(sent).length) return true;
    waiting = {};
    const { ok } = await quietRequest("/api/quick", "PUT", sent);
    if (!ok) waiting = { ...sent, ...waiting };
    return ok;
  });
  return saving;
}

/** What the sheet behind the plus shows. Reads it again after anything saves. */
export function useQuickSheet() {
  const queryClient = useQueryClient();
  const [data, setData] = useState<Quick | null>(null);
  const [failed, setFailed] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const retry = useCallback(async () => setUnsaved(!(await save())), []);

  const load = useCallback(async () => {
    await retry();
    const r = await jsonRequest("/api/quick", "GET");
    // Every list of habits reads one copy, so a tick here shows on Home and around the plus too.
    if (r.ok) { const { userId, today, habits, progression } = r.body as Quick; queryClient.setQueryData<TodayPayload>(todayHabitsKey(userId, today), { habits, progression }); }
    // The layout is only ever changed here, so a slower reply can't undo a newer tap.
    if (r.ok) setData((now) => ({ ...(r.body as Quick), ...(now ? { hidden: now.hidden, order: now.order, links: now.links } : waiting) }));
    setFailed(!r.ok);
  }, [retry, queryClient]);
  useEffect(() => {
    const first = setTimeout(load); // after the sheet is up, so opening it never waits
    window.addEventListener(SAVED_EVENT, load);
    return () => { clearTimeout(first); window.removeEventListener(SAVED_EVENT, load); };
  }, [load]);

  function configure(change: QuickSettings) {
    setData((now) => now && { ...now, ...change });
    waiting = { ...waiting, ...change };
    void retry();
  }

  return { data, failed, load, configure, unsaved, retry };
}

/** Today's habits from that copy, so a tick lands at once, connection or not. */
export function useSheetHabits({ userId, today, habits, progression }: Quick) {
  return useQuery<TodayPayload>({ queryKey: todayHabitsKey(userId, today), initialData: { habits, progression }, enabled: false }).data.habits;
}
