"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { phoneNotify } from "@/components/reminders/use-phone";
import { markShown } from "@/components/reminders/use-due-reminders";
import { jsonRequest } from "@/lib/api-client";
import { autosave } from "@/lib/autosave";
import { newId } from "@/lib/ids";
import { hhmmNow, timeReached } from "@/lib/reminders";
import type { ReminderRow } from "@/lib/queries/reminders";

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
type Change = { timeOfDay: string; weekdays?: number[] };

/** A time, and maybe days, that save themselves. There is no button to forget. */
function useSavedTime(before: Change, send: (change: Change, said: string) => Promise<boolean>) {
  const router = useRouter();
  const [time, setTime] = useState(before.timeOfDay);
  const [days, setDays] = useState(before.weekdays);
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saver] = useState(() => autosave<() => Promise<boolean>>((run) => run()));

  function save(change: Change, later: boolean) {
    if (!change.timeOfDay) return saver.drop();
    const past = timeReached(change.timeOfDay, hhmmNow(Intl.DateTimeFormat().resolvedOptions().timeZone));
    saver.set(async () => {
      setSaving(true);
      const ok = await send(change, past ? "Saved. It's already past that time today" : "Saved");
      setSaving(false);
      setError(ok ? null : "That didn't save, so nothing changed. Try again.");
      if (ok) router.refresh();
      // Never leave a time on screen that isn't set.
      else { setTime(before.timeOfDay); setDays(before.weekdays); }
      return ok;
    }, later);
  }

  return {
    time, days, typing, saving, error,
    pickDays: (next: number[]) => { setDays(next); if (time) save({ timeOfDay: time, weekdays: next }, false); },
    field: {
      value: time,
      // The Android app's clock answers once, when you press OK. A keyboard answers at every key.
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        const picked = e.target.value, byKeys = !phoneNotify();
        // "Clear" in Android's clock changes nothing: the bin is what deletes one.
        setTime(picked || (byKeys ? "" : before.timeOfDay));
        save({ timeOfDay: picked, weekdays: days }, byKeys);
      },
      onFocus: () => setTyping(!phoneNotify()),
      onBlur: () => { setTyping(false); if (time) void saver.flush(); else setTime(before.timeOfDay); },
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") void saver.flush(); },
    },
  };
}

/** Change one that is already set. */
export function useEditReminder(row: ReminderRow, pickDays: boolean) {
  return useSavedTime({ timeOfDay: row.timeOfDay, ...(pickDays ? { weekdays: row.weekdays ?? EVERY_DAY } : {}) }, async (change, said) => {
    const r = await jsonRequest(`/api/reminders/${row.id}`, "PATCH", change, said);
    if (r.ok && said !== "Saved") markShown(row.id, change.timeOfDay);
    return r.ok;
  });
}

/** Set a new one. `about` is its kind and what it is for. `onDone` once it shows in `reminders` and you have left the field. */
export function useNewReminder(about: Record<string, string>, pickDays: boolean, reminders: ReminderRow[], onDone: () => void) {
  const [id] = useState(newId); // one id from the first key to the last, so it can never be stored twice
  const made = useRef(false);
  const state = useSavedTime({ timeOfDay: "", ...(pickDays ? { weekdays: EVERY_DAY } : {}) }, async (change, said) => {
    let r = made.current ? null : await jsonRequest("/api/reminders", "POST", { id, ...about, ...change }, said);
    if (r?.ok) made.current = true;
    // Already there, from an earlier key or a reply that got lost: give it the newest time.
    if (!r || r.body?.replayed) r = await jsonRequest(`/api/reminders/${id}`, "PATCH", change, said);
    if (r.ok && said !== "Saved") markShown(id, change.timeOfDay);
    return r.ok;
  });
  const finished = !state.typing && !state.saving && reminders.some((r) => r.id === id);
  useEffect(() => { if (finished) onDone(); }, [finished, onDone]);
  return state;
}
