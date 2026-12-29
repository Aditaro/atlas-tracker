"use client";

import { useCallback, useState } from "react";
import { Bell, BellRing, Pencil, Plus } from "lucide-react";
import { useNotifications } from "@/components/reminders/use-phone";
import { useEditReminder, useNewReminder } from "@/components/reminders/use-reminder-time";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";
import { clock, REMINDER_TARGETS, whenText, type TargetKind } from "@/lib/reminders";
import type { ReminderRow } from "@/lib/queries/reminders";

const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]] as const;
const QUIET: Partial<Record<ReminderRow["kind"], string>> = {
  habit: "Quiet once you've done it", goal: "Quiet once you've written a note", challenge: "Quiet once the day is done", hobby: "Quiet once you've logged it", measure: "Quiet once you've logged it",
};
/** A habit has its own days, and a task its own date. */
const hasDays = (kind: string) => kind !== "habit" && kind !== "task";

/** Shows only while notifications are off. */
export function AllowNotifications() {
  const { allowed, onPhone, ask } = useNotifications();
  if (allowed === "granted" || allowed === "unsupported") return null;
  const blocked = allowed === "denied";
  return (
    <div role="status" className="space-y-3 rounded-card bg-surface-2 p-4">
      <p className="flex items-center gap-2 text-sm font-medium"><BellRing className="size-4 text-accent" aria-hidden />{blocked ? "Notifications are blocked" : "Notifications are off"}</p>
      <p className="text-sm text-text-secondary">
        {onPhone
          ? blocked ? "Android isn't letting Atlas remind you. Switch notifications on in Android's settings." : "Reminders can only reach you with Atlas closed if notifications are allowed."
          : blocked ? "Reminders show only while Atlas is open. To get them as notifications, allow them for this site in your browser's settings." : "Reminders show while Atlas is open. Allow notifications to see them over other windows too."}
      </p>
      {blocked && !onPhone ? null : <Button type="button" variant="primary" onClick={ask}>{blocked ? "Open the setting" : "Allow notifications"}</Button>}
    </div>
  );
}

function DayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  return (
    <div role="group" aria-label="On which days" className="grid grid-cols-7 gap-1">
      {DAYS.map(([day, label]) => {
        const on = value.includes(day), last = on && value.length === 1; // no days at all would mean never
        return <button key={day} type="button" aria-pressed={on} onClick={() => { if (!last) onChange(on ? value.filter((d) => d !== day) : [...value, day]); }} className={`press h-11 rounded-card border text-xs ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-muted"}`}>{label}</button>;
      })}
    </div>
  );
}

export function EditReminder({ row }: { row: ReminderRow }) {
  const { field, days, pickDays, saving, error } = useEditReminder(row, row.kind === "daily" || (hasDays(row.kind) && row.targetId !== null));
  return (
    <div className="space-y-2">
      {days ? <DayPicker value={days} onChange={pickDays} /> : null}
      <div className="flex items-center gap-3">
        <input type="time" aria-label={`Time for ${row.label}`} {...field} className="h-11 rounded-card border border-border bg-surface-2 px-3 text-[0.9375rem] text-text" />
        {saving ? <span className="text-xs text-text-muted">Saving…</span> : null}
      </div>
      <FormError error={error} />
    </div>
  );
}

/** One that is set: what and when, a switch, and ways to change or delete it. `next` is when it comes again, where that is known. */
export function OwnReminder({ row, named, next }: { row: ReminderRow; named?: boolean; next?: string }) {
  const { act, error, pending } = useAct();
  const [editing, setEditing] = useState(false);
  const note = [named && row.enabled ? next : null, QUIET[row.kind]].filter(Boolean).join(". ");
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          {named ? <p className="text-[0.9375rem] font-medium break-words">{row.label}</p> : null}
          <p className={`text-sm ${named ? "text-text-secondary" : "font-medium"} ${row.enabled ? "" : "text-text-muted line-through"}`}>{whenText(row)}</p>
          <p className="text-[0.8125rem] text-text-muted">{row.enabled ? note : "Off"}</p>
        </div>
        <label className="flex size-11 shrink-0 items-center justify-center">
          <input type="checkbox" role="switch" aria-label={`Reminder for ${row.label}`} checked={row.enabled} disabled={pending} onChange={() => void act(`/api/reminders/${row.id}`, "PATCH", { enabled: !row.enabled }, undefined, undefined, row.enabled ? "Off" : "Back on")} />
        </label>
        <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-expanded={editing} aria-label={`Change the reminder for ${row.label}`} onClick={() => setEditing(!editing)}><Pencil className="size-[1.125rem]" aria-hidden /></Button>
        <ActButton icon="delete" url={`/api/reminders/${row.id}`} method="DELETE" ask={`Delete the reminder for “${row.label}”?`} preview={whenText(row)} aria-label={`Delete the reminder for ${row.label}`}>Delete</ActButton>
      </div>
      {editing ? <EditReminder row={row} /> : null}
      <FormError error={error} />
    </li>
  );
}

/** Picking a time is what sets it. `about` says what it is for; without it the time can't be picked yet. */
export function NewReminder({ about, pickDays, reminders, onStart, onDone }: { about: Record<string, string> | null; pickDays: boolean; reminders: ReminderRow[]; onStart?: () => void; onDone: () => void }) {
  const { field, days, pickDays: setDays, saving, error } = useNewReminder(about ?? {}, pickDays, reminders, onDone);
  return (
    <div className="space-y-3">
      {days ? <DayPicker value={days} onChange={setDays} /> : null}
      <label className="block text-sm text-text-secondary">
        {saving ? "Saving…" : "Pick a time and it's set"}
        <input type="time" disabled={!about} {...field} onFocus={() => { onStart?.(); field.onFocus(); }} className={`${INPUT_CLASS} disabled:opacity-50`} />
      </label>
      <FormError error={error} />
    </div>
  );
}

/** An optional nudge, right where the thing itself lives. Pass every reminder; it finds its own. */
export function RemindMe({ kind, targetId, name, reminders }: { kind: TargetKind; targetId: string; name: string; reminders: ReminderRow[] }) {
  const { allowed, onPhone } = useNotifications();
  const [adding, setAdding] = useState(false), [round, setRound] = useState(0);
  const done = useCallback(() => { setAdding(false); setRound((n) => n + 1); }, []);
  const mine = reminders.filter((r) => r.kind === kind && r.targetId === targetId), on = mine.filter((r) => r.enabled);
  return (
    <details>
      <summary aria-label={`Remind me about ${name}`} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-secondary">
        <Bell className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0">
          {on.length === 1 ? whenText(on[0]) : on.length ? `Reminds you at ${on.map((r) => clock(r.timeOfDay)).join(", ")}` : mine.length ? "Reminder is off" : "Remind me"}
          {on.length && onPhone && allowed !== "granted" ? <span className="block text-xs text-critical">Can&apos;t reach you: notifications are off</span> : null}
        </span>
      </summary>
      <div className="space-y-3 pt-1 pb-2">
        <AllowNotifications />
        {mine.length ? <ul className="divide-y divide-border">{mine.map((r) => <OwnReminder key={r.id} row={r} />)}</ul> : null}
        {adding || !mine.length
          ? <NewReminder key={round} about={{ kind, [REMINDER_TARGETS[kind]]: targetId }} pickDays={hasDays(kind)} reminders={mine} onStart={() => setAdding(true)} onDone={done} />
          : <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden />Add another time</Button>}
      </div>
    </details>
  );
}
