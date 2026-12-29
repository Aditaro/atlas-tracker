import Link from "next/link";
import { Flag } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Meter } from "@/components/ui/rows";
import { CheckinForm, Milestones } from "@/components/goals/goal-extras";
import { GoalActions } from "@/components/goals/goal-actions";
import type { GoalSummary } from "@/lib/queries/goals";
import { NoteBox, NoteLog } from "@/components/ui/note-log";
import { RemindMe } from "@/components/reminders/remind-me";
import type { ReminderRow } from "@/lib/queries/reminders";
import { LOCALE, shortDate } from "@/lib/dates";

export function GoalList({ goals, today, reminders }: { goals: GoalSummary[]; today: string; reminders: ReminderRow[] }) {
  if (goals.length === 0) return <Card className="mt-4"><EmptyState icon={Flag} action={<Link href="/goals/new" className={buttonVariants({ variant: "surface" })}>Set a goal</Link>} message="Set one outcome that an existing record can measure for you, or follow one with notes." /></Card>;
  return <div className="panels mt-4 space-y-4">{goals.map((goal) => <GoalCard key={goal.id} goal={goal} today={today} reminders={reminders} />)}</div>;
}

function GoalCard({ goal, today, reminders }: { goal: GoalSummary; today: string; reminders: ReminderRow[] }) {
  const progress = goal.progress;
  const unit = goal.unit ? ` ${goal.unit}` : "";
  const state = goal.status === "paused" ? "Paused" : goal.status === "abandoned" ? "Abandoned" : goal.status === "achieved" ? "Marked achieved" : null;
  const pace = state ?? (!progress ? null : progress.complete ? "Achieved" : progress.overdue ? "Past deadline" : progress.onTrack ? "On track" : "Behind pace");
  const left = progress && progress.daysRemaining !== null && !progress.complete ? `${progress.daysRemaining} days left` : !progress && goal.dueOn && goal.status === "active" ? `By ${shortDate(goal.dueOn, { relativeTo: today })}` : null;
  const next = goal.milestones.find((m) => m.doneOn === null);
  return <Card className="p-5">
    <h2 className="font-display text-xl font-bold text-pretty break-words">{goal.title}</h2>
    {progress ? <>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[0.9375rem] text-text-secondary">
        <span data-numeric className="font-display text-[2.75rem] leading-tight font-bold text-text">{Math.round(progress.pct * 100)}%</span>
        <span data-numeric>{`${formatNumber(progress.current)} / ${formatNumber(goal.targetValue)}${unit}`}</span>
      </p>
      <Meter filled={Math.round(progress.pct * 100)} of={100} label={`${goal.title} progress`} />
      <p className="mt-2 text-[0.9375rem] text-text-secondary"><strong className="text-text">{pace}</strong>{left ? `, ${left}` : ""}</p>
    </> : goal.byNotes ? <>
      {pace || left || goal.notes.length ? <p className="mt-1 text-[0.9375rem] text-text-secondary">{pace || left ? <span className="mr-3">{pace ?? left}</span> : null}{goal.notes.length ? <span>{`${goal.notes.length} note${goal.notes.length === 1 ? "" : "s"}`}</span> : null}</p> : null}
      {goal.status === "active" ? <NoteBox url={`/api/goals/${goal.id}/notes`} title={goal.title} today={today} /> : null}
      <NoteLog url={`/api/goals/${goal.id}/notes`} notes={goal.notes.map((n) => ({ id: n.id, body: n.body, label: shortDate(n.date, { relativeTo: today }) }))} />
    </> : <p className="mt-3 text-[0.9375rem] text-text-secondary">What this goal followed was deleted, so it can&apos;t fill in any more. Start a new goal to follow something else, and delete this one under Checkpoints, check-in, status.</p>}
    {goal.cadence ? <div className="mt-4"><div className="flex items-baseline justify-between text-[0.8125rem] text-text-secondary"><span>{goal.cadence.kind === "weekly" ? "This week" : "This month"}</span><span data-numeric>{formatNumber(goal.cadence.progress.current)} / {formatNumber(goal.cadence.progress.target)}{goal.cadence.progress.met ? " · done" : ` · ${goal.cadence.progress.daysLeft} days left`}</span></div><div className="mt-2"><Meter filled={Math.round(goal.cadence.progress.pct * 100)} of={100} label={`${goal.title}, ${goal.cadence.kind === "weekly" ? "this week" : "this month"}`} /></div></div> : null}
    {next ? <p className="mt-3 flex items-baseline gap-2 border-t border-border pt-3 text-[0.9375rem]"><span className="shrink-0 text-text-muted">Next</span><span className="min-w-0 flex-1 truncate">{next.title}</span><span data-numeric className={`shrink-0 text-[0.8125rem] ${next.status === "overdue" ? "text-critical" : "text-text-muted"}`}>{next.status === "overdue" ? "Overdue, " : ""}{shortDate(next.dueOn, { relativeTo: today })}</span></p> : null}
    {goal.status === "active" ? <div className="mt-3 border-t border-border pt-1"><RemindMe kind="goal" targetId={goal.id} name={goal.title} reminders={reminders} /></div> : null}
    <details className="border-t border-border">
      <summary aria-label={`More for ${goal.title}`} className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">{goal.byNotes ? "Checkpoints, status" : "Checkpoints, check-in, status"}</summary>
      {goal.description ? <p className="mt-1 text-[0.9375rem] text-pretty text-text-secondary">{goal.description}</p> : null}
      {goal.source ? <p className="mt-2 text-[0.8125rem] text-text-muted">Counted from {goal.source.label} ({goal.source.aggregation.replace("_", " ")})</p> : null}
      {goal.breakdown.length > 0 ? <ul className="mt-2 space-y-0.5 text-[0.8125rem] text-text-secondary" aria-label="Where it comes from">{goal.breakdown.map((part) => <li key={part.label} className="flex justify-between"><span>{part.label}</span><span data-numeric>{formatNumber(part.value)}</span></li>)}</ul> : null}
      <Milestones goal={goal} today={today} />
      {goal.byNotes ? null : <CheckinForm goal={goal} />}
      <GoalActions id={goal.id} title={goal.title} status={goal.status} />
    </details>
  </Card>;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 }).format(value);
}
