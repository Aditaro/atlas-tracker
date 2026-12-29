"use client";

import { X } from "lucide-react";
import { useDueReminders } from "@/components/reminders/use-due-reminders";
import { usePhonePlan } from "@/components/reminders/use-phone";
import { clock } from "@/lib/reminders";

/** What `useDueReminders` finds due, in the corner until you dismiss it. */
export function ReminderPoller() {
  const { shown, dismiss } = useDueReminders();
  usePhonePlan();

  if (shown.length === 0) return null;
  return (
    <div className="fixed right-3 bottom-20 z-50 flex max-w-xs flex-col gap-2" role="status" aria-live="polite">
      {shown.map((d) => (
        <div key={d.id} className="flex items-start gap-2 rounded-card border border-border bg-surface p-3 text-sm shadow-[var(--shadow)]">
          <div className="flex-1">
            <p className="text-xs text-text-muted">Reminder, {clock(d.timeOfDay)}</p>
            <p>{d.label}</p>
          </div>
          <button type="button" aria-label="Dismiss" className="-my-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center text-text-muted hover:text-text" onClick={() => dismiss(d.id)}>
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
