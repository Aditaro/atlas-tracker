"use client";

import { Check } from "lucide-react";
import { useChallengeCard } from "@/components/challenges/use-challenge-card";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Quote } from "@/components/ui/quote";
import { StarBurst } from "@/components/ui/star-burst";
import { RemindMe } from "@/components/reminders/remind-me";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { shortDate } from "@/lib/dates";
import type { ReminderRow } from "@/lib/queries/reminders";
import type { ChallengeSummary } from "@/lib/queries/challenges";

export function ChallengeList({ challenges, today, reminders }: { challenges: ChallengeSummary[]; today: string; reminders: ReminderRow[] }) {
  if (challenges.length === 0) {
    return <Card className="mt-4"><EmptyState message="Start with one finite promise to yourself. Its rules can fit study, health, creative work, or anything else." /></Card>;
  }
  return <div className="mt-4 space-y-3">{challenges.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} today={today} reminders={reminders} />)}</div>;
}

/** `compact` is the Today version: tick and save. Abandoning lives on the Challenges page. */
export function ChallengeCard({ challenge, today, compact = false, reminders = [] }: { challenge: ChallengeSummary; today: string; compact?: boolean; reminders?: ReminderRow[] }) {
  const { valueOf, type, tick, saveAmounts, hasAmounts, pending, error, passed } = useChallengeCard(challenge, today);
  const progress = challenge.progress;
  const canCheckIn = Boolean(challenge.attempt && progress?.outcome === "in_progress" && !progress.mustRestart && progress.currentDayIndex);
  const pct = progress ? Math.round(progress.completionPct * 100) : 0;

  return <Card>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><h2 className="truncate font-semibold">{challenge.name}</h2>{challenge.description && !compact ? <p className="mt-1 text-sm text-text-muted">{challenge.description}</p> : null}</div>
      <span data-numeric className="shrink-0 text-xs text-text-muted">{progress ? `${progress.passedDays}/${challenge.durationDays}` : "Not started"}</span>
    </div>
    {progress ? <><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="grow-in h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} /></div><p className="mt-1.5 text-xs text-text-muted">{challenge.attempt?.outcome === "abandoned" ? "Abandoned" : challenge.attempt?.outcome === "failed" ? "Failed attempt" : progress.outcome === "completed" ? "Completed" : progress.mustRestart ? `Day ${progress.failedOnDayIndex} was missed, so a strict challenge starts over` : `Day ${progress.currentDayIndex ?? challenge.durationDays} of ${challenge.durationDays} · ${challenge.strictMode ? "strict" : "flexible"}`}</p></> : null}
    {canCheckIn ? <form onSubmit={(event) => { event.preventDefault(); saveAmounts(); }} className="mt-4 space-y-2 border-t border-border pt-3">
      <h3 className="text-xs font-semibold text-text-secondary">Today</h3>
      {challenge.rules.map((rule) => {
        const current = valueOf(rule.id);
        const amount = rule.kind !== "bool";
        if (rule.kind === "note") return <label key={rule.id} className="block px-1 text-sm">{rule.label}
          <textarea rows={2} maxLength={2000} value={current.value} onChange={(event) => type(rule.id, event.target.value)} placeholder="How did it go today?" className={`${INPUT_CLASS} h-auto py-2`} />
        </label>;
        return <label key={rule.id} className="flex min-h-11 items-center gap-3 rounded-lg px-1 text-sm hover:bg-surface-2">
          {amount ? <input type="number" min={0} step="any" aria-label={`${rule.label} value`} value={current.value} onChange={(event) => type(rule.id, event.target.value)} className="h-9 w-20 rounded-md border border-border bg-surface px-2 text-sm" /> : <input type="checkbox" checked={current.done} onChange={(event) => tick(rule.id, event.target.checked)} className="size-5" />}
          <span className="min-w-0 flex-1">{rule.label}{amount ? <span className="ml-1 text-xs text-text-muted">/ {rule.targetValue} {rule.unit}</span> : null}</span>
          {!amount && current.done ? <Check className="check-in size-4 text-accent" aria-label="Done" /> : null}
        </label>;
      })}
      <FormError error={error} />
      {hasAmounts ? <Button type="submit" variant="primary" size="sm" className="h-11" disabled={pending}>{pending ? "Saving…" : "Save today"}</Button> : null}
      {passed ? <div role="status" className="relative"><StarBurst play={passed} /><p className="text-sm font-medium text-spark">Today is done</p><Quote mood="done" seed={challenge.id + today} className="mt-1" /></div> : null}
    </form> : null}
    {challenge.attempt?.outcome === "in_progress" && (!compact || progress?.mustRestart) ? <div className="mt-4 flex gap-2 border-t border-border pt-3">
      {progress?.mustRestart ? <ActButton url={`/api/challenges/${challenge.id}/restart`} method="POST" variant="primary">Restart attempt</ActButton> : null}
      {compact ? null : <ActButton url={`/api/challenges/${challenge.id}/abandon`} method="POST" ask="Abandon this attempt? Its history will be kept.">Abandon</ActButton>}
    </div> : null}
    {!compact && challenge.notes.length ? <details className="mt-3 border-t border-border"><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-secondary">Your notes ({challenge.notes.length})</summary><ul className="space-y-3 pb-2">{challenge.notes.map((note, i) => <li key={i} className="text-sm"><span className="block text-xs text-text-muted">{shortDate(note.date, { relativeTo: today })}</span><span className="break-words whitespace-pre-wrap">{note.text}</span></li>)}</ul></details> : null}
    {!compact && challenge.attempt?.outcome === "in_progress" ? <div className="mt-3 border-t border-border pt-1"><RemindMe kind="challenge" targetId={challenge.id} name={challenge.name} reminders={reminders} /></div> : null}
    {compact ? null : <div className="mt-3 flex border-t border-border pt-3"><ActButton url={`/api/challenges/${challenge.id}`} method="DELETE" ask={`Delete “${challenge.name}”? Its whole history goes too.`} aria-label={`Delete ${challenge.name}`}>Delete</ActButton></div>}
    {error && !canCheckIn ? <p role="alert" className="mt-3 text-sm text-critical">{error}</p> : null}
  </Card>;
}
