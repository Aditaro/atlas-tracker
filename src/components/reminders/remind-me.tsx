"use client";

import { useState, useSyncExternalStore } from "react";
import { Bell, BellRing } from "lucide-react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS, useAct } from "@/components/ui/form";
import { newId } from "@/lib/ids";
import { daysText, REMINDER_TARGETS, type TargetKind } from "@/lib/reminders";
import type { ReminderRow } from "@/lib/queries/reminders";

const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]] as const;
const EVERY_DAY = DAYS.map(([d]) => d as number);
const QUIET: Partial<Record<ReminderRow["kind"], string>> = {
  habit: "Quiet once you've done it", task: "On the day it's planned", goal: "Quiet once you've written a note", challenge: "Quiet once the day is done", hobby: "Quiet once you've logged it", measure: "Quiet once you've logged it",
};

/* The Android app tells the page through window.__atlasNotify; a browser has its own Notification. */
const phone = () => (window as { __atlasNotify?: string }).__atlasNotify;
const watch = (tell: () => void) => { addEventListener("atlas-notify", tell); return () => removeEventListener("atlas-notify", tell); };
const permission = () => phone() ?? (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

/** Shows only while notifications are off. */
export function AllowNotifications() {
  const allowed = useSyncExternalStore(watch, permission, () => "granted");
  if (allowed === "granted" || allowed === "unsupported") return null;
  const ask = () => { if (phone()) location.href = "atlas://notifications"; else void Notification.requestPermission().then(() => dispatchEvent(new Event("atlas-notify"))); };
  return (
    <div className="space-y-3 rounded-card border border-border bg-surface p-4">
      <p className="flex items-center gap-2 text-sm font-medium"><BellRing className="size-4 text-spark" aria-hidden />Notifications are off</p>
      <p className="text-sm text-text-secondary">Reminders can only reach you with Atlas closed if notifications are allowed.</p>
      <Button type="button" variant="primary" onClick={ask}>Allow notifications</Button>
    </div>
  );
}

export function DayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  return (
    <div role="group" aria-label="On which days" className="grid grid-cols-7 gap-1">
      {DAYS.map(([day, label]) => {
        const on = value.includes(day);
        return <button key={day} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((d) => d !== day) : [...value, day])} className={`press h-11 rounded-lg border text-xs ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-muted"}`}>{label}</button>;
      })}
    </div>
  );
}

export function TimeField({ row }: { row: ReminderRow }) {
  const { act, error, pending } = useAct();
  return (
    <>
      <input type="time" aria-label={`Time for ${row.label}`} defaultValue={row.timeOfDay} disabled={pending} onBlur={(e) => { if (e.target.value && e.target.value !== row.timeOfDay) void act(`/api/reminders/${row.id}`, "PATCH", { timeOfDay: e.target.value }); }} className="h-11 rounded-lg border border-border bg-surface-2 px-2 text-sm text-text" />
      <FormError error={error} />
    </>
  );
}

export function OwnReminder({ row }: { row: ReminderRow }) {
  const when = row.kind === "habit" || row.kind === "task" ? null : daysText(row.weekdays);
  return (
    <li className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className={`min-w-0 flex-1 text-sm font-medium ${row.enabled ? "" : "text-text-muted"}`}>{row.label}</span>
        <TimeField key={row.timeOfDay} row={row} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-text-muted">
        <span className="mr-auto">{[when, QUIET[row.kind]].filter(Boolean).join(". ")}{row.enabled ? "" : ", paused"}</span>
        <ActButton url={`/api/reminders/${row.id}`} method="PATCH" body={{ enabled: !row.enabled }} aria-label={`${row.enabled ? "Pause" : "Resume"} the reminder for ${row.label}`}>{row.enabled ? "Pause" : "Resume"}</ActButton>
        <ActButton url={`/api/reminders/${row.id}`} method="DELETE" ask="Delete it?" aria-label={`Delete the reminder for ${row.label}`}>Delete</ActButton>
      </div>
    </li>
  );
}

/** An optional nudge, right where the thing itself lives. Pass every reminder; it finds its own. */
export function RemindMe({ kind, targetId, name, reminders }: { kind: TargetKind; targetId: string; name: string; reminders: ReminderRow[] }) {
  const { act, error, pending } = useAct();
  const [time, setTime] = useState("18:00"), [days, setDays] = useState(EVERY_DAY), [id, setId] = useState(newId);
  const mine = reminders.filter((r) => r.kind === kind && r.targetId === targetId);
  // A habit has its own days, and a task its own date.
  const pickDays = kind !== "habit" && kind !== "task";
  return (
    <details>
      <summary aria-label={`Remind me about ${name}`} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-secondary">
        <Bell className="size-4" aria-hidden />
        {mine.length ? `Reminds you at ${mine.map((r) => r.timeOfDay).join(", ")}` : "Remind me"}
      </summary>
      <div className="space-y-3 pt-1 pb-2">
        <AllowNotifications />
        {mine.length ? <ul className="-mx-4 divide-y divide-border">{mine.map((r) => <OwnReminder key={r.id} row={r} />)}</ul> : null}
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act("/api/reminders", "POST", { id, kind, [REMINDER_TARGETS[kind]]: targetId, timeOfDay: time, ...(pickDays ? { weekdays: days } : {}) }, () => setId(newId())); }}>
          {pickDays ? <DayPicker value={days} onChange={setDays} /> : null}
          <div className="flex items-end gap-2">
            <label className="flex-1 text-xs text-text-secondary">At<input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className={INPUT_CLASS} /></label>
            <Button type="submit" size="sm" className="h-11" disabled={pending || !days.length}>{mine.length ? "Add another" : "Remind me"}</Button>
          </div>
          <FormError error={error} />
        </form>
      </div>
    </details>
  );
}
