"use client";

import { useCallback, useState } from "react";
import { BellRing } from "lucide-react";
import { AllowNotifications, EditReminder, NewReminder, OwnReminder } from "@/components/reminders/remind-me";
import { useNotifications, useTestReminder } from "@/components/reminders/use-phone";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { AUTOMATIC, type AutomaticKind } from "@/lib/reminders";
import type { ReminderRow } from "@/lib/queries/reminders";

type Option = { id: string; name: string };
const chip = (on: boolean) => `press min-h-11 rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

/** `next` says when each one that is on comes again. One that is missing has nothing coming. */
export function ReminderManager({ reminders, next, habits, tasks, onPhone }: { reminders: ReminderRow[]; next: Record<string, string>; habits: Option[]; tasks: Option[]; onPhone: boolean }) {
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
        {mine.length ? <Card className="mb-3 p-0"><ul className="divide-y divide-border">{mine.map((r) => <OwnReminder key={r.id} row={r} named next={next[r.id] ? `Next: ${next[r.id]}` : "Nothing coming up"} />)}</ul></Card> : null}
        <Card><AddReminder habits={habits} tasks={tasks} reminders={mine} /></Card>
        <p className="mt-2 text-xs text-text-muted">Goals, challenges, hobbies and measures each have their own &ldquo;Remind me&rdquo;.</p>
      </section>

      {onPhone ? <PhoneCheck /> : null}

      <p className="text-xs text-text-muted">
        {onPhone ? "They arrive on time, even when Atlas is closed. " : "On this computer they show while Atlas is open. "}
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
        <input type="checkbox" role="switch" checked={on} disabled={pending} className="shrink-0" onChange={() => void (row ? act(`/api/reminders/${row.id}`, "PATCH", { enabled: !on }) : act("/api/reminders", "POST", { id: newId(), kind, timeOfDay: time }))} />
        <span className="flex-1"><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-text-muted">{detail}</span></span>
      </label>
      {row && on ? <div className="mt-1 pl-14"><EditReminder row={row} /></div> : null}
      <FormError error={error} />
    </li>
  );
}

type Kind = "habit" | "daily" | "task";
function AddReminder({ habits, tasks, reminders }: { habits: Option[]; tasks: Option[]; reminders: ReminderRow[] }) {
  const [kind, setKind] = useState<Kind>("habit"), [target, setTarget] = useState(""), [title, setTitle] = useState(""), [round, setRound] = useState(0);
  const done = useCallback(() => { setTarget(""); setTitle(""); setRound((n) => n + 1); }, []);
  const options = kind === "habit" ? habits : tasks;
  const about = kind === "daily" ? (title.trim() ? { kind, title: title.trim() } : null) : target ? { kind, [kind === "habit" ? "habitId" : "taskId"]: target } : null;
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Remind me about" className="flex flex-wrap gap-2">
        {([["habit", "A habit"], ["task", "A task"], ["daily", "Anything"]] as const).map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); done(); }} className={chip(kind === k)}>{label}</button>)}
      </div>
      {kind === "daily" ? <label className="block text-sm text-text-secondary">What should it say?<input className={INPUT} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Plan the day" /></label>
        : options.length ? <label className="block text-sm text-text-secondary">Which one?<select className={INPUT} value={target} onChange={(e) => { setTarget(e.target.value); setRound((n) => n + 1); }}><option value="">Choose…</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          : <p className="text-sm text-text-secondary">{kind === "habit" ? "You have no habits yet." : "No tasks are planned for a day."}</p>}
      <NewReminder key={round} about={about} pickDays={kind === "daily"} reminders={reminders} onDone={done} />
    </div>
  );
}

/** Only in the Android app: prove the road from the phone's alarm to you works, and what to do when it doesn't. */
function PhoneCheck() {
  const { allowed } = useNotifications();
  const { sent, send, openSettings } = useTestReminder();
  return (
    <Card className="space-y-4">
      <CardHeader title="Do they reach you?" icon={BellRing} />
      {allowed === "granted" ? <Button type="button" variant="primary" size="lg" className="w-full" disabled={sent === "coming"} onClick={send}>Send a test reminder</Button> : null}
      <p role="status" className="text-sm text-text-secondary empty:hidden">{sent === "coming" ? "Coming in 10 seconds. You can close Atlas." : sent === "late" ? "Nothing came? Try the battery setting below." : ""}</p>
      <p className="text-sm text-text-secondary">Some phones, like Xiaomi, Oppo, Vivo, OnePlus and Samsung, stop apps to save battery, and their reminders with them. Open Atlas&apos;s settings, tap Battery and choose Unrestricted.</p>
      <Button type="button" size="lg" className="w-full" onClick={openSettings}>Open Atlas&apos;s settings</Button>
    </Card>
  );
}
