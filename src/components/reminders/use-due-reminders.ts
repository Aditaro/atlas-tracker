"use client";

import { useEffect, useState } from "react";
import { quietRequest } from "@/lib/api-client";

type Due = { id: string; label: string; timeOfDay: string };
const KEY = "atlas.reminders.fired";

/** Ids already shown today, so a reminder appears once per day per browser. */
function readFired(today: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { today: string; ids: string[] } | null;
    return v?.today === today ? v.ids : [];
  } catch {
    return [];
  }
}

/**
 * Checks what is due once a minute while Atlas is open and shows it in-app, plus
 * an OS notification if permission was granted. A failed check is ignored; the
 * next tick tries again. ponytail: nothing fires while the app is closed; the
 * desktop shell can reuse /api/reminders/due for that later.
 */
export function useDueReminders() {
  const [shown, setShown] = useState<Due[]>([]);

  useEffect(() => {
    let stopped = false;
    async function check() {
      try {
        const res = await quietRequest("/api/reminders/due", "GET");
        if (!res.ok || stopped) return;
        const { due, today } = res.body as { due: Due[]; today: string };
        const fired = readFired(today);
        const fresh = due.filter((d) => !fired.includes(d.id));
        if (fresh.length === 0) return;
        localStorage.setItem(KEY, JSON.stringify({ today, ids: [...fired, ...fresh.map((d) => d.id)] }));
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
