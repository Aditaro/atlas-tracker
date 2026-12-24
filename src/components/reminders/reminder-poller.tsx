"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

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
export function ReminderPoller() {
  const [shown, setShown] = useState<Due[]>([]);

  useEffect(() => {
    let stopped = false;
    async function check() {
      try {
        const res = await fetch("/api/reminders/due", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const { due, today } = (await res.json()) as { due: Due[]; today: string };
        const fired = readFired(today);
        const fresh = due.filter((d) => !fired.includes(d.id));
        if (fresh.length === 0) return;
        localStorage.setItem(KEY, JSON.stringify({ today, ids: [...fired, ...fresh.map((d) => d.id)] }));
        setShown((s) => [...s, ...fresh]);
        if ("Notification" in window && Notification.permission === "granted") {
          for (const d of fresh) new Notification("Atlas reminder", { body: d.label, tag: d.id });
        }
      } catch {
        // offline or server restarting: try again next minute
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

  if (shown.length === 0) return null;
  return (
    <div className="fixed right-3 bottom-20 z-50 flex max-w-xs flex-col gap-2" role="status" aria-live="polite">
      {shown.map((d) => (
        <div key={d.id} className="flex items-start gap-2 rounded-card border border-border bg-surface p-3 text-sm shadow-[var(--shadow)]">
          <div className="flex-1">
            <p className="text-xs text-text-muted">Reminder · {d.timeOfDay}</p>
            <p>{d.label}</p>
          </div>
          <button type="button" aria-label="Dismiss" className="text-text-muted hover:text-text" onClick={() => setShown((s) => s.filter((x) => x.id !== d.id))}>
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
