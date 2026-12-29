"use client";

import { useCheckinForm, useMilestones } from "@/components/goals/use-goal-extras";
import { Button } from "@/components/ui/button";
import type { GoalSummary } from "@/lib/queries/goals";
import { confirmFirst } from "@/components/ui/confirm";
import { FormError } from "@/components/ui/form";

const inputClass = "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-accent";
const CONFIDENCE = ["Not at all", "Doubtful", "Unsure", "Fairly", "Very"] as const;

/** The weekly reflection for one goal. Saving again this week edits it. */
export function CheckinForm({ goal }: { goal: GoalSummary }) {
  const saved = goal.checkin;
  const { open, setOpen, confidence, setConfidence, feeling, setFeeling, blockers, setBlockers, note, setNote, error, pending, submit } = useCheckinForm(goal);

  return <div className="mt-3 border-t border-border pt-3">
    <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
      <span>{saved ? `This week: ${saved.confidence}/5 confident` : goal.lastCheckin ? `Last check-in: ${goal.lastCheckin.confidence}/5` : "No check-ins yet"}</span>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="tap rounded-lg px-2 py-1 text-accent hover:bg-surface-2 hover:underline">{open ? "Close" : saved ? "Edit check-in" : "Weekly check-in"}</button>
    </div>
    {open ? <form onSubmit={submit} className="mt-3 space-y-3">
      <fieldset><legend className="mb-1.5 text-sm text-text-secondary">How confident are you in this goal?</legend>
        <div className="flex flex-wrap gap-2">{CONFIDENCE.map((label, index) => <button key={label} type="button" aria-pressed={confidence === index + 1} onClick={() => setConfidence(index + 1)} className={`h-10 rounded-lg border px-3 text-sm ${confidence === index + 1 ? "border-accent bg-accent/10" : "border-border bg-surface-2 text-text-secondary"}`}>{index + 1} · {label}</button>)}</div>
      </fieldset>
      <input aria-label="How it felt" maxLength={200} value={feeling} onChange={(e) => setFeeling(e.target.value)} placeholder="How did it feel this week?" className={inputClass} />
      <textarea aria-label="What is blocking you" rows={2} maxLength={1000} value={blockers} onChange={(e) => setBlockers(e.target.value)} placeholder="What's in the way?" className={inputClass} />
      <textarea aria-label="Note" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything else" className={inputClass} />
      <FormError error={error} />
      <Button type="submit" variant="primary" size="sm" disabled={pending}>{pending ? "Saving…" : "Save check-in"}</Button>
    </form> : null}
  </div>;
}

/** Dated checkpoints on the way to a goal. */
export function Milestones({ goal, today }: { goal: GoalSummary; today: string }) {
  const { title, setTitle, dueOn, setDueOn, error, pending, add, setDone, remove } = useMilestones(goal, today);

  return <div className="mt-3 border-t border-border pt-3">
    <p className="text-xs font-medium text-text-secondary">Checkpoints</p>
    {goal.milestones.length > 0 ? <ul className="mt-2 space-y-1.5">{goal.milestones.map((m) => <li key={m.id} className="flex items-center gap-2 text-sm">
      <input type="checkbox" aria-label={`Mark "${m.title}" ${m.doneOn ? "not done" : "done"}`} checked={m.doneOn !== null} disabled={pending}
        onChange={() => setDone(m.id, m.doneOn === null)} className="size-4" />
      <span className={`min-w-0 flex-1 truncate ${m.status === "done" ? "text-text-muted line-through" : ""}`}>{m.title}</span>
      <span data-numeric className={`shrink-0 text-xs ${m.status === "overdue" ? "text-critical" : "text-text-muted"}`}>{m.status === "overdue" ? "Overdue · " : ""}{m.dueOn}</span>
      <button type="button" aria-label={`Remove "${m.title}"`} disabled={pending} onClick={async () => { if (await confirmFirst(`Delete “${m.title}”?`)) remove(m.id); }} className="shrink-0 rounded px-1.5 text-text-muted hover:bg-surface-2 hover:text-text">×</button>
    </li>)}</ul> : <p className="mt-1 text-xs text-text-muted">None yet. Break the goal into dated steps.</p>}
    <form onSubmit={add} className="mt-2 flex flex-wrap gap-2">
      <input aria-label="Checkpoint" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Next checkpoint" className={`${inputClass} min-w-40 flex-1`} />
      <input aria-label="Due date" type="date" required value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={`${inputClass} w-auto`} />
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Adding…" : "Add"}</Button>
    </form>
    {error ? <p role="alert" className="mt-1 text-sm text-critical">{error}</p> : null}
  </div>;
}
