"use client";

import Link from "next/link";
import { Check, ChessKnight, Flame, X } from "lucide-react";
import { useChallengeCard } from "@/components/challenges/use-challenge-card";
import { ActButton } from "@/components/ui/act-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Meter } from "@/components/ui/rows";
import { Quote } from "@/components/ui/quote";
import { StarBurst } from "@/components/ui/star-burst";
import { RemindMe } from "@/components/reminders/remind-me";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { isRuleSatisfied } from "@/lib/challenges";
import { shortDate } from "@/lib/dates";
import type { ReminderRow } from "@/lib/queries/reminders";
import type { ChallengeSummary } from "@/lib/queries/challenges";

export function ChallengeList({ challenges, today, reminders }: { challenges: ChallengeSummary[]; today: string; reminders: ReminderRow[] }) {
  if (challenges.length === 0) {
    return <Card className="mt-4"><EmptyState icon={Flame} action={<Link href="/challenges/new" className={buttonVariants({ variant: "surface" })}>Start a challenge</Link>} message="Start with one finite promise to yourself. Its rules can fit study, health, creative work, or anything else." /></Card>;
  }
  return <div className="panels mt-4 space-y-4">{challenges.map((challenge) => <ChallengeCard key={challenge.id} challenge={challenge} today={today} reminders={reminders} />)}</div>;
}

/** `compact` is the Today version: tick and save. Abandoning lives on the Challenges page. */
export function ChallengeCard({ challenge, today, compact = false, reminders = [] }: { challenge: ChallengeSummary; today: string; compact?: boolean; reminders?: ReminderRow[] }) {
  const { valueOf, type, tick, saveAmounts, hasAmounts, pending, error, passed } = useChallengeCard(challenge, today);
  const progress = challenge.progress;
  const canCheckIn = Boolean(challenge.attempt && progress?.outcome === "in_progress" && !progress.mustRestart && progress.currentDayIndex);
  const running = challenge.attempt?.outcome === "in_progress";
  const Name = compact ? "h3" : "h2";
  const met = (rule: ChallengeSummary["rules"][number]) => {
    const now = valueOf(rule.id);
    return isRuleSatisfied({ ...rule, targetValue: rule.targetValue ?? undefined }, { ruleId: rule.id, done: rule.kind === "note" ? now.value.trim() !== "" : now.done, value: rule.kind === "note" || now.value === "" ? undefined : Number(now.value) });
  };
  const over = challenge.attempt?.outcome === "abandoned" ? "Abandoned" : challenge.attempt?.outcome === "failed" ? "Failed attempt" : progress?.outcome === "completed" ? "Completed"
    : progress?.mustRestart ? `Day ${progress.failedOnDayIndex} was missed, so a strict challenge starts over` : null;

  // On Home it sits on the page itself, under its own heading.
  return <Card className={compact ? "bg-transparent p-0" : "p-5"}>
    <div className="flex items-start justify-between gap-3">
      <Name className={`min-w-0 text-pretty break-words ${compact ? "font-semibold" : "font-display text-xl font-bold"}`}>{challenge.name}</Name>
      <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{!progress ? "Not started" : compact ? `${progress.passedDays}/${challenge.durationDays}` : challenge.strictMode ? "Strict" : "Flexible"}</span>
    </div>
    {progress && !compact ? <>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        {over ? <span className="text-[0.9375rem] text-text-secondary">{over}.</span> : <><span data-numeric className="font-display text-[2.75rem] leading-tight font-bold">Day {progress.currentDayIndex ?? challenge.durationDays}</span><span className="text-[0.9375rem] text-text-secondary">of {challenge.durationDays}</span></>}
        <span className="ml-auto text-[0.9375rem] text-text-secondary"><strong data-numeric className="text-text">{progress.passedDays}</strong> kept{progress.failedDays ? <>, <strong data-numeric className="text-text">{progress.failedDays}</strong> missed</> : null}</span>
      </p>
      <div className="mt-3"><Board progress={progress} name={challenge.name} of={challenge.durationDays} /></div>
    </> : null}
    {progress && compact ? <><div className="mt-3"><Meter filled={progress.passedDays} of={challenge.durationDays} label={`${challenge.name}, days kept`} /></div><p className="mt-2 text-[0.8125rem] text-text-muted">{over ?? `Day ${progress.currentDayIndex ?? challenge.durationDays} of ${challenge.durationDays} · ${challenge.strictMode ? "strict" : "flexible"}`}</p></> : null}
    {canCheckIn ? <form onSubmit={(event) => { event.preventDefault(); saveAmounts(); }} className={compact ? "mt-2" : "mt-6"}>
      {compact ? null : <h3 className="flex items-baseline justify-between text-base font-semibold">Today<span data-numeric className="font-sans text-[0.8125rem] font-normal text-text-muted">{challenge.rules.filter(met).length} of {challenge.rules.length} done</span></h3>}
      <div className="divide-y divide-border">{challenge.rules.map((rule) => {
        const current = valueOf(rule.id), done = met(rule);
        if (rule.kind === "note") return <label key={rule.id} className="block py-3 text-[0.9375rem]">{rule.label}
          <textarea rows={2} maxLength={2000} value={current.value} onChange={(event) => type(rule.id, event.target.value)} placeholder="How did it go today?" className={`${INPUT_CLASS} h-auto py-2`} />
        </label>;
        const ring = `grid size-7 shrink-0 place-items-center rounded-full border-2 ${done ? "border-accent bg-accent text-accent-ink" : "border-border-strong text-transparent"}`;
        return <label key={rule.id} className="flex min-h-14 items-center gap-3 py-1.5 text-[0.9375rem]">
          {rule.kind === "bool" ? <span className="relative grid size-7 shrink-0"><input type="checkbox" checked={current.done} onChange={(event) => tick(rule.id, event.target.checked)} className="peer absolute inset-0 size-full opacity-0" /><span aria-hidden className={`${ring} peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent`}><Check className={`size-4 ${done ? "check-in" : ""}`} strokeWidth={3} /></span></span>
            : <span aria-hidden className={ring}><Check className="size-4" strokeWidth={3} /></span>}
          <span className="min-w-0 flex-1"><span className="block">{rule.label}</span>{rule.kind === "bool" || rule.targetValue === null ? null : <span className="block text-[0.8125rem] text-text-muted">{rule.targetValue} {rule.unit}</span>}</span>
          {rule.kind === "bool" ? null : <input type="number" inputMode="decimal" min={0} step="any" aria-label={`${rule.label} value`} placeholder="0" value={current.value} onChange={(event) => type(rule.id, event.target.value)} data-numeric className="h-11 w-20 shrink-0 rounded-lg border border-border bg-surface-2 px-2 text-center text-base font-semibold" />}
        </label>;
      })}</div>
      <FormError error={error} />
      {hasAmounts ? <Button type="submit" variant="primary" size="sm" className={`mt-3 h-11 ${compact ? "" : "w-full"}`} disabled={pending}>{pending ? "Saving…" : "Save today"}</Button> : null}
      {passed ? <div role="status" className="relative mt-3"><StarBurst play={passed} /><p className="text-sm font-medium text-spark">Today is done</p><Quote mood="done" seed={challenge.id + today} className="mt-1" /></div> : null}
    </form> : null}
    {running && progress?.mustRestart ? <div className="mt-4"><ActButton url={`/api/challenges/${challenge.id}/restart`} method="POST" variant="primary">Restart attempt</ActButton></div> : null}
    {compact ? null : <>
      {running ? <div className="mt-4 border-t border-border pt-1"><RemindMe kind="challenge" targetId={challenge.id} name={challenge.name} reminders={reminders} /></div> : null}
      <details className="border-t border-border">
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-text-secondary">{challenge.notes.length ? `Your notes (${challenge.notes.length}) and more` : "About it, and more"}</summary>
        {challenge.description ? <p className="mb-3 text-[0.9375rem] text-pretty text-text-secondary">{challenge.description}</p> : null}
        {challenge.notes.length ? <ul className="mb-3 space-y-3">{challenge.notes.map((note, i) => <li key={i} className="text-sm"><span className="block text-xs text-text-muted">{shortDate(note.date, { relativeTo: today })}</span><span className="break-words whitespace-pre-wrap">{note.text}</span></li>)}</ul> : null}
        <div className="flex gap-2">
          {running ? <ActButton url={`/api/challenges/${challenge.id}/abandon`} method="POST" ask="Abandon this attempt? Its history will be kept.">Abandon</ActButton> : null}
          <ActButton url={`/api/challenges/${challenge.id}`} method="DELETE" ask={`Delete “${challenge.name}”? Its whole history goes too.`} aria-label={`Delete ${challenge.name}`}>Delete</ActButton>
        </div>
      </details>
    </>}
    {error && !canCheckIn ? <p role="alert" className="mt-3 text-sm text-critical">{error}</p> : null}
  </Card>;
}

/** A square for every day, and your piece standing on today. Past a few months the squares are too small, so it is a bar. */
function Board({ progress, name, of }: { progress: NonNullable<ChallengeSummary["progress"]>; name: string; of: number }) {
  const label = `${name}: ${progress.passedDays} of ${of} days kept${progress.failedDays ? `, ${progress.failedDays} missed` : ""}`;
  if (of > 120) return <Meter filled={progress.passedDays} of={of} label={label} />;
  return (
    <div role="img" aria-label={label} className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${of > 40 ? 15 : 10}, minmax(0, 1fr))` }}>
      {progress.days.map((day) => {
        const today = day.dayIndex === progress.currentDayIndex;
        return <span key={day.dayIndex} className={`grid aspect-square place-items-center rounded-[2px] ${day.status === "passed" ? "bg-accent text-accent-ink" : day.status === "failed" ? "border border-critical text-critical" : "bg-surface-3 text-text"} ${today ? "outline-2 outline-offset-1 outline-text" : ""}`}>
          {today ? <ChessKnight className="size-[70%]" strokeWidth={2.25} /> : day.status === "failed" ? <X className="size-[60%]" /> : null}
        </span>;
      })}
    </div>
  );
}
