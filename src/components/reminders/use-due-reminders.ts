"use client";

import { useEffect, useState } from "react";
import { phoneNotify } from "@/components/reminders/use-phone";
import { quietRequest } from "@/lib/api-client";
import { todayLocal } from "@/lib/dates";

type Due = { id: string; label: string; timeOfDay: string };
const KEY = "atlas.reminders.fired";

/** With its time, so moving one to later today still shows it then. */
const shownKey = (id: string, time: string) => `${id}@${time}`;

/** What was already shown today, so a reminder appears once per day per browser. */
function readFired(today: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { today: string; ids: string[] } | null;
    return v?.today === today ? v.ids : [];
  } catch {
    return [];
  }
}

/** Set to a time that has already passed: leave it for its next day. */
export function markShown(id: string, time: string) {
  try {
    const today = todayLocal();
    localStorage.setItem(KEY, JSON.stringify({ today, ids: [...readFired(today), shownKey(id, time)] }));
  } catch {
    // full storage: it shows once more, no harm
  }
}

/**
 * Checks what is due once a minute while Atlas is open and shows it in-app, plus
 * an OS notification if permission was granted. A failed check is ignored; the
 * next tick tries again. The Android app shows them itself, to the minute, open or
 * closed, so there this only steps in while notifications are off.
 */
export function useDueReminders() {
  const [shown, setShown] = useState<Due[]>([]);

  useEffect(() => {
    let stopped = false;
    async function check() {
      // Asked first: on the phone there is nothing to do here, and looking it up every minute costs battery.
      if (phoneNotify() === "granted") return;
      try {
        const res = await quietRequest("/api/reminders/due", "GET");
        if (!res.ok || stopped) return;
        const { due, today } = res.body as { due: Due[]; today: string };
        const fired = readFired(today);
        const fresh = due.filter((d) => !fired.includes(shownKey(d.id, d.timeOfDay)));
        if (fresh.length === 0) return;
        localStorage.setItem(KEY, JSON.stringify({ today, ids: [...fired, ...fresh.map((d) => shownKey(d.id, d.timeOfDay))] }));
        setShown((s) => [...s, ...fresh]);
        if ("Notification" in window && Notification.permission === "granted") {
          for (const d of fresh) new Notification("Atlas reminder", { body: d.label, tag: d.id });
        }
      } catch {
        // an unreadable reply or full storage: try again next minute
      }
    }
    void check();
    const timer = setInterval(check, 60_000);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return { shown, dismiss: (id: string) => setShown((s) => s.filter((x) => x.id !== id)) };
}
