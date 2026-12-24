"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { newId } from "@/lib/ids";
import type { GoalSummary } from "@/lib/queries/goals";

const inputClass = "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-accent";
const CONFIDENCE = ["Not at all", "Doubtful", "Unsure", "Fairly", "Very"] as const;

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  const response = await fetch(url, {
    method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (response?.ok) return null;
  const detail = await response?.json().catch(() => null);
  return detail?.error ?? "That didn't save. Check your connection.";
}

/** The weekly reflection for one goal. Saving again this week edits it. */
export function CheckinForm({ goal }: { goal: GoalSummary }) {
  const router = useRouter();
  const saved = goal.checkin;
  const [open, setOpen] = useState(false);
  const [confidence, setConfidence] = useState(saved?.confidence ?? 0);
  const [feeling, setFeeling] = useState(saved?.feeling ?? "");
  const [blockers, setBlockers] = useState(saved?.blockers ?? "");
  const [note, setNote] = useState(saved?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (confidence < 1) { setError("Pick how confident you feel."); return; }
    setPending(true);
    setError(null);
    const failure = await send(`/api/goals/${goal.id}/checkins`, "POST", {
      weekStart: goal.weekStart, confidence, feeling: feeling || null, blockers: blockers || null, note: note || null,
    });
    setPending(false);
    if (failure) { setError(failure); return; }
    setOpen(false);
    router.refresh();
  }

  return <div className="mt-3 border-t border-border pt-3">
    <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
      <span>{saved ? `This week: ${saved.confidence}/5 confident` : goal.lastCheckin ? `Last check-in: ${goal.lastCheckin.confidence}/5` : "No check-ins yet"}</span>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="rounded-lg px-2 py-1 text-accent hover:bg-surface-2 hover:underline">{open ? "Close" : saved ? "Edit check-in" : "Weekly check-in"}</button>
    </div>
    {open ? <form onSubmit={submit} className="mt-3 space-y-3">
      <fieldset><legend className="mb-1.5 text-sm text-text-secondary">How confident are you in this goal?</legend>
        <div className="flex flex-wrap gap-2">{CONFIDENCE.map((label, index) => <button key={label} type="button" aria-pressed={confidence === index + 1} onClick={() => setConfidence(index + 1)} className={`h-10 rounded-lg border px-3 text-sm ${confidence === index + 1 ? "border-accent bg-accent/10" : "border-border bg-surface-2 text-text-secondary"}`}>{index + 1} · {label}</button>)}</div>
      </fieldset>
      <input aria-label="How it felt" maxLength={200} value={feeling} onChange={(e) => setFeeling(e.target.value)} placeholder="How did it feel this week?" className={inputClass} />
      <textarea aria-label="What is blocking you" rows={2} maxLength={1000} value={blockers} onChange={(e) => setBlockers(e.target.value)} placeholder="What's in the way?" className={inputClass} />
      <textarea aria-label="Note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything else" className={inputClass} />
      {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
      <Button type="submit" variant="primary" size="sm" disabled={pending}>{pending ? "Saving…" : "Save check-in"}</Button>
    </form> : null}
  </div>;
}

/** Dated checkpoints on the way to a goal. */
export function Milestones({ goal, today }: { goal: GoalSummary; today: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(action: () => Promise<string | null>) {
    setPending(true);
    setError(null);
    const failure = await action();
    setPending(false);
    if (failure) setError(failure); else router.refresh();
    return failure === null;
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (await run(() => send(`/api/goals/${goal.id}/milestones`, "POST", { id: newId(), title, dueOn }))) setTitle("");
  }

  return <div className="mt-3 border-t border-border pt-3">
    <p className="text-xs font-medium text-text-secondary">Checkpoints</p>
    {goal.milestones.length > 0 ? <ul className="mt-2 space-y-1.5">{goal.milestones.map((m) => <li key={m.id} className="flex items-center gap-2 text-sm">
      <input type="checkbox" aria-label={`Mark "${m.title}" ${m.doneOn ? "not done" : "done"}`} checked={m.doneOn !== null} disabled={pending}
        onChange={() => run(() => send(`/api/goals/${goal.id}/milestones/${m.id}`, "PATCH", { done: m.doneOn === null }))} className="size-4 accent-[var(--accent)]" />
      <span className={`min-w-0 flex-1 truncate ${m.status === "done" ? "text-text-muted line-through" : ""}`}>{m.title}</span>
      <span data-numeric className={`shrink-0 text-xs ${m.status === "overdue" ? "text-critical" : "text-text-muted"}`}>{m.status === "overdue" ? "Overdue · " : ""}{m.dueOn}</span>
      <button type="button" aria-label={`Remove "${m.title}"`} disabled={pending} onClick={() => run(() => send(`/api/goals/${goal.id}/milestones/${m.id}`, "DELETE"))} className="shrink-0 rounded px-1.5 text-text-muted hover:bg-surface-2 hover:text-text">×</button>
    </li>)}</ul> : <p className="mt-1 text-xs text-text-muted">None yet. Break the goal into dated steps.</p>}
    <form onSubmit={add} className="mt-2 flex flex-wrap gap-2">
      <input aria-label="Checkpoint" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Next checkpoint" className={`${inputClass} min-w-40 flex-1`} />
      <input aria-label="Due date" type="date" required value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={`${inputClass} w-auto`} />
      <Button type="submit" size="sm" disabled={pending}>Add</Button>
    </form>
    {error ? <p role="alert" className="mt-1 text-sm text-critical">{error}</p> : null}
  </div>;
}
