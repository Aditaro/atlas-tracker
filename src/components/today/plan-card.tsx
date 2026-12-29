import Link from "next/link";
import { Flag, Flame } from "lucide-react";
import { ChallengeCard } from "@/components/challenges/challenge-list";
import { Card, CardHeader } from "@/components/ui/card";
import type { ChallengeSummary } from "@/lib/queries/challenges";
import type { GoalSummary } from "@/lib/queries/goals";
import { LOCALE, shortDate } from "@/lib/dates";

const SHOWN = 4;
const number = (value: number) => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(value);

/** Challenges you're in the middle of, with today's rules ready to tick. */
export function TodayChallenges({ challenges, today }: { challenges: ChallengeSummary[]; today: string }) {
  const running = challenges.filter((c) => c.attempt?.outcome === "in_progress" && c.progress?.outcome !== "completed");
  if (running.length === 0) return null;
  return (
    <section aria-label="Challenges" className="space-y-3">
      <Heading icon={Flame} label="Challenges" href="/challenges" />
      {/* Keyed by the day so yesterday's ticks never carry over at midnight. */}
      {running.map((c) => <ChallengeCard key={`${c.id}:${today}`} challenge={c} today={today} compact />)}
    </section>
  );
}

/** Active goals and how far along they are. Progress comes from what you log, so there is nothing to tick. */
export function TodayGoals({ goals, today }: { goals: GoalSummary[]; today: string }) {
  const active = goals.filter((g) => g.status === "active");
  if (active.length === 0) return null;
  return (
    <Card>
      <CardHeader title="Goals" icon={Flag} action={<Link href="/goals" className="tap text-xs text-accent hover:underline">Open</Link>} />
      <ul className="space-y-1">
        {active.slice(0, SHOWN).map((goal) => <li key={goal.id}><GoalLine goal={goal} today={today} /></li>)}
      </ul>
      {active.length > SHOWN ? <Link href="/goals" className="mt-1 -mb-2 flex min-h-11 items-center text-xs text-accent hover:underline">{active.length - SHOWN} more</Link> : null}
    </Card>
  );
}

/** A goal and how far along it is, or that you got there. */
export function GoalLine({ goal, today }: { goal: GoalSummary; today: string }) {
  // "3 of 5 this week" is what you can act on today; the overall total is the fallback.
  const now = goal.cadence
    ? { ...goal.cadence.progress, label: `${goal.unit ? `${goal.unit} ` : ""}${goal.cadence.kind === "weekly" ? "this week" : "this month"}` }
    : goal.progress ? { current: goal.progress.current, target: goal.targetValue, pct: goal.progress.pct, label: goal.unit ?? "" } : null;
  const pct = now ? Math.round(Math.min(1, Math.max(0, now.pct)) * 100) : 0;
  const says = goal.status === "achieved" ? "Reached" : goal.status === "abandoned" ? "Dropped" : goal.status === "paused" ? "Paused"
    : now ? `${number(now.current)} / ${number(now.target)} ${now.label}`
    : goal.byNotes ? (goal.notes[0] ? `Last note ${goal.notes[0].date === today ? "today" : shortDate(goal.notes[0].date, { relativeTo: today })}` : "No notes yet") : "Source unavailable";
  return (
    <Link href="/goals" className="flex min-h-11 flex-col justify-center rounded-lg hover:bg-surface-2">
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">{goal.title}</span>
        <span data-numeric className="shrink-0 text-xs text-text-muted">{says}</span>
      </span>
      {now ? (
        <span role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.title} progress`} className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3">
          <span className="grow-in block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </span>
      ) : null}
    </Link>
  );
}

function Heading({ icon: Icon, label, href }: { icon: typeof Flame; label: string; href: string }) {
  return (
    <div className="flex items-center justify-between px-1">
      <h2 className="flex items-center gap-1.5 text-xs font-semibold text-text-muted"><Icon className="size-3.5 text-accent" aria-hidden />{label}</h2>
      <Link href={href} className="tap text-xs text-accent hover:underline">Open</Link>
    </div>
  );
}
