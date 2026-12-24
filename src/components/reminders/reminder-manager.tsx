"use client";

import { useState } from "react";
import { AllowNotifications, DayPicker, OwnReminder, TimeField } from "@/components/reminders/remind-me";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS as INPUT, useAct } from "@/components/ui/form";
import { newId } from "@/lib/ids";
import { AUTOMATIC, type AutomaticKind } from "@/lib/reminders";
import type { ReminderRow } from "@/lib/queries/reminders";

type Option = { id: string; name: string };
const chip = (on: boolean) => `press min-h-11 rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

export function ReminderManager({ reminders, habits, tasks, onPhone }: { reminders: ReminderRow[]; habits: Option[]; tasks: Option[]; onPhone: boolean }) {
  const mine = reminders.filter((r) => !(r.kind in AUTOMATIC));

  return (
    <div className="space-y-5">
      <AllowNotifications />

      <section aria-labelledby="auto">
        <h2 id="auto" className="mb-2 text-sm font-semibold text-text-secondary">Atlas can remind you by itself</h2>
        <Card className="p-0"><ul className="divide-y divide-border">{(Object.keys(AUTOMATIC) as AutomaticKind[]).map((kind) => <Automatic key={kind} kind={kind} row={reminders.find((r) => r.kind === kind)} />)}</ul></Card>
      </section>

      <section aria-labelledby="own">
        <h2 id="own" className="mb-2 text-sm font-semibold text-text-secondary">Your own</h2>
        {mine.length ? <Card className="mb-3 p-0"><ul className="divide-y divide-border">{mine.map((r) => <OwnReminder key={r.id} row={r} />)}</ul></Card> : null}
        <Card><AddReminder habits={habits} tasks={tasks} /></Card>
        <p className="mt-2 text-xs text-text-muted">Goals, challenges, hobbies and measures each have their own &ldquo;Remind me&rdquo;.</p>
      </section>

      <p className="text-xs text-text-muted">
        {onPhone ? "They arrive even when Atlas is closed, sometimes a few minutes late to save battery. " : "On this computer they show while Atlas is open. "}
        Anything you&apos;ve already done stays quiet. A locked phone shows only &ldquo;Atlas reminder&rdquo;.
      </p>
    </div>
  );
}

function Automatic({ kind, row }: { kind: AutomaticKind; row: ReminderRow | undefined }) {
  const { act, error, pending } = useAct();
  const { label, detail, time } = AUTOMATIC[kind], on = Boolean(row?.enabled);
  return (
    <li className="px-4 py-3">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" role="switch" checked={on} disabled={pending} className="size-5 shrink-0 accent-accent" onChange={() => void (row ? act(`/api/reminders/${row.id}`, "PATCH", { enabled: !on }) : act("/api/reminders", "POST", { id: newId(), kind, timeOfDay: time }))} />
        <span className="flex-1"><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-text-muted">{detail}</span></span>
      </label>
      {row && on ? <div className="mt-1 pl-8"><TimeField key={row.timeOfDay} row={row} /></div> : null}
      <FormError error={error} />
    </li>
  );
}

function AddReminder({ habits, tasks }: { habits: Option[]; tasks: Option[] }) {
  const { act, error, pending } = useAct();
  const [kind, setKind] = useState<"habit" | "daily" | "task">("habit");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [time, setTime] = useState("20:00");
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const options = kind === "habit" ? habits : tasks;
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void act("/api/reminders", "POST", { id: newId(), kind, timeOfDay: time, ...(kind === "daily" ? { title, weekdays: days } : kind === "habit" ? { habitId: target } : { taskId: target }) }, () => { setTitle(""); setTarget(""); }); }}>
      <div role="radiogroup" aria-label="Remind me about" className="flex flex-wrap gap-2">
        {([["habit", "A habit"], ["task", "A task"], ["daily", "Anything"]] as const).map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setTarget(""); }} className={chip(kind === k)}>{label}</button>)}
      </div>
      {kind === "daily" ? <label className="block text-sm text-text-secondary">What should it say?<input className={INPUT} value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} placeholder="Plan the day" /></label>
        : options.length ? <label className="block text-sm text-text-secondary">Which one?<select className={INPUT} value={target} required onChange={(e) => setTarget(e.target.value)}><option value="">Choose…</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          : <p className="text-sm text-text-secondary">{kind === "habit" ? "You have no habits yet." : "No tasks are planned for a day."}</p>}
      {kind === "daily" ? <DayPicker value={days} onChange={setDays} /> : null}
      <label className="block text-sm text-text-secondary">At<input type="time" className={INPUT} value={time} required onChange={(e) => setTime(e.target.value)} /></label>
      <FormError error={error} />
      <Button type="submit" variant="primary" disabled={pending || (kind === "daily" ? !days.length : !target)}>Add reminder</Button>
    </form>
  );
}
