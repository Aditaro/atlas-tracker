import { Card, EmptyState } from "@/components/ui/card";
import { CheckinForm, Milestones } from "@/components/goals/goal-extras";
import { GoalActions } from "@/components/goals/goal-actions";
import type { GoalSummary } from "@/lib/queries/goals";
import { GoalNoteBox, GoalNotes } from "@/components/goals/goal-notes";
import { RemindMe } from "@/components/reminders/remind-me";
import type { ReminderRow } from "@/lib/queries/reminders";
import { LOCALE, shortDate } from "@/lib/dates";

export function GoalList({ goals, today, reminders }: { goals: GoalSummary[]; today: string; reminders: ReminderRow[] }) {
  if (goals.length === 0) return <Card className="mt-4"><EmptyState message="Set one outcome that an existing record can measure for you, or follow one with notes." /></Card>;
  return <div className="mt-4 space-y-3">{goals.map((goal) => <GoalCard key={goal.id} goal={goal} today={today} reminders={reminders} />)}</div>;
}

function GoalCard({ goal, today, reminders }: { goal: GoalSummary; today: string; reminders: ReminderRow[] }) {
  const progress = goal.progress;
  const pct = progress ? Math.round(progress.pct * 100) : 0;
  const unit = goal.unit ? ` ${goal.unit}` : "";
  return <Card className={goal.status === "abandoned" || goal.status === "achieved" ? "opacity-75" : ""}>
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-semibold">{goal.title}</h2>{goal.description ? <p className="mt-1 text-sm text-text-muted">{goal.description}</p> : null}</div><span data-numeric className="shrink-0 text-xs text-text-muted">{progress ? `${formatNumber(progress.current)} / ${formatNumber(goal.targetValue)}${unit}` : goal.byNotes ? (goal.notes.length ? `${goal.notes.length} note${goal.notes.length === 1 ? "" : "s"}` : "") : "Source unavailable"}</span></div>
    {progress ? <><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="grow-in h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></div><p className="mt-1.5 text-xs text-text-muted">{goal.status === "paused" ? "Paused" : goal.status === "abandoned" ? "Abandoned" : goal.status === "achieved" ? "Marked achieved" : progress.complete ? "Achieved" : progress.overdue ? "Past deadline" : progress.onTrack ? "On track" : "Behind pace"}{progress.daysRemaining !== null && !progress.complete ? ` · ${progress.daysRemaining} days left` : ""}</p></> : goal.byNotes ? <>
      {goal.status !== "active" || goal.dueOn ? <p className="mt-1.5 text-xs text-text-muted">{goal.status === "active" ? `By ${shortDate(goal.dueOn!, { relativeTo: today })}` : goal.status === "achieved" ? "Marked achieved" : goal.status === "paused" ? "Paused" : "Abandoned"}</p> : null}
      {goal.status === "active" ? <GoalNoteBox goalId={goal.id} title={goal.title} today={today} /> : null}
      <GoalNotes goalId={goal.id} notes={goal.notes.map((n) => ({ id: n.id, body: n.body, label: shortDate(n.date, { relativeTo: today }) }))} />
    </> : <p className="mt-3 text-xs text-critical">The linked source is no longer available.</p>}
    {goal.cadence ? <div className="mt-3"><div className="flex items-baseline justify-between text-xs text-text-secondary"><span>{goal.cadence.kind === "weekly" ? "This week" : "This month"}</span><span data-numeric>{formatNumber(goal.cadence.progress.current)} / {formatNumber(goal.cadence.progress.target)}{goal.cadence.progress.met ? " · done" : ` · ${goal.cadence.progress.daysLeft} days left`}</span></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="grow-in h-full rounded-full bg-accent" style={{ width: `${Math.round(goal.cadence.progress.pct * 100)}%` }} /></div></div> : null}
    {goal.source ? <p className="mt-3 border-t border-border pt-3 text-xs text-text-muted">From {goal.source.label} · {goal.source.aggregation.replace("_", " ")}</p> : null}
    {goal.breakdown.length > 0 ? <ul className="mt-2 space-y-0.5 text-xs text-text-secondary" aria-label="Where it comes from">{goal.breakdown.map((part) => <li key={part.label} className="flex justify-between"><span>{part.label}</span><span data-numeric>{formatNumber(part.value)}</span></li>)}</ul> : null}
    <Milestones goal={goal} today={today} />
    {goal.byNotes ? null : <CheckinForm goal={goal} />}
    {goal.status === "active" ? <div className="mt-3 border-t border-border pt-1"><RemindMe kind="goal" targetId={goal.id} name={goal.title} reminders={reminders} /></div> : null}
    <GoalActions id={goal.id} title={goal.title} status={goal.status} />
  </Card>;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 }).format(value);
}
