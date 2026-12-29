"use client";

import { useCallback, useState } from "react";
import { Cake, Flame, Wallet } from "lucide-react";
import { AllowNotifications, EditReminder, NewReminder, OwnReminder } from "@/components/reminders/remind-me";
import { useNotifications, useTestReminder } from "@/components/reminders/use-phone";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { Tile } from "@/components/ui/rows";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { AUTOMATIC, type AutomaticKind } from "@/lib/reminders";
import type { ReminderRow } from "@/lib/queries/reminders";

type Option = { id: string; name: string };
const LOOK = { money: { icon: Wallet, family: "money" }, birthday: { icon: Cake, family: "life" }, streak: { icon: Flame, family: "habits" } } satisfies Record<AutomaticKind, object>;

/** `up` is the very next one of all. `next` says when each one that is on comes again. One that is missing has nothing coming. */
export function ReminderManager({ reminders, up, next, habits, tasks, onPhone }: { reminders: ReminderRow[]; up: { text: string; when: string } | null; next: Record<string, string>; habits: Option[]; tasks: Option[]; onPhone: boolean }) {
  const mine = reminders.filter((r) => !(r.kind in AUTOMATIC));

  return (
    <div className="panels space-y-4">
      <div className="space-y-3 empty:hidden">
        {up ? (
          <Card className="cut-card p-5">
            <p className="text-[0.8125rem] text-text-muted">Coming up</p>
            <p data-numeric className="font-display text-[1.75rem] leading-tight font-bold">{up.when}</p>
            <p className="mt-1 text-[0.9375rem] break-words text-text-secondary">{up.text}</p>
          </Card>
        ) : null}
        <AllowNotifications />
      </div>

      <section aria-label="Atlas can remind you by itself">
        <CardHeader title="Atlas can remind you by itself" />
        <ul className="divide-y divide-border">{(Object.keys(AUTOMATIC) as AutomaticKind[]).map((kind) => <Automatic key={kind} kind={kind} row={reminders.find((r) => r.kind === kind)} />)}</ul>
      </section>

      <section aria-label="Your own">
        <CardHeader title="Your own" />
        {mine.length ? <ul className="mb-4 divide-y divide-border border-b border-border">{mine.map((r) => <OwnReminder key={r.id} row={r} named next={next[r.id] ? `Next: ${next[r.id]}` : "Nothing coming up"} />)}</ul> : null}
        <div className="mt-3"><AddReminder habits={habits} tasks={tasks} reminders={mine} /></div>
        <p className="mt-3 text-[0.8125rem] text-text-muted">Goals, challenges, hobbies and measures each have their own &ldquo;Remind me&rdquo;.</p>
      </section>

      {onPhone ? <PhoneCheck /> : null}

      <p className="text-[0.8125rem] text-text-muted">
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
    <li className="py-3">
      <label className="flex items-center gap-3">
        <Tile {...LOOK[kind]} />
        <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-medium">{label}</span><span className="block text-[0.8125rem] text-pretty text-text-muted">{detail}</span></span>
        <input type="checkbox" role="switch" checked={on} disabled={pending} className="shrink-0" onChange={() => void (row ? act(`/api/reminders/${row.id}`, "PATCH", { enabled: !on }) : act("/api/reminders", "POST", { id: newId(), kind, timeOfDay: time }))} />
      </label>
      {row && on ? <div className="mt-2 pl-13"><EditReminder row={row} /></div> : null}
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
      <div role="group" aria-label="Remind me about" className="segs">
        {([["habit", "A habit"], ["task", "A task"], ["daily", "Anything"]] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); done(); }} className="press">{label}</button>)}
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
    <section aria-label="Do they reach you?" className="space-y-3">
      <CardHeader title="Do they reach you?" />
      {allowed === "granted" ? <Button type="button" variant="primary" size="lg" className="w-full" disabled={sent === "coming"} onClick={send}>Send a test reminder</Button> : null}
      <p role="status" className="text-sm text-text-secondary empty:hidden">{sent === "coming" ? "Coming in 10 seconds. You can close Atlas." : sent === "late" ? "Nothing came? Try the battery setting below." : ""}</p>
      <p className="text-[0.9375rem] text-text-secondary">Some phones, like Xiaomi, Oppo, Vivo, OnePlus and Samsung, stop apps to save battery, and their reminders with them. Open Atlas&apos;s settings, tap Battery and choose Unrestricted.</p>
      <Button type="button" size="lg" className="w-full" onClick={openSettings}>Open Atlas&apos;s settings</Button>
    </section>
  );
}
