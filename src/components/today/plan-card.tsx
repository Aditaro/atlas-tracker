import Link from "next/link";
import { Flag, Flame } from "lucide-react";
import { ChallengeCard } from "@/components/challenges/challenge-list";
import { CardHeader } from "@/components/ui/card";
import { Meter, Rows } from "@/components/ui/rows";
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
    <section aria-label="Challenges" >
      <CardHeader title="Challenges" icon={Flame} action={<Open href="/challenges" />} />
      {/* Keyed by the day so yesterday's ticks never carry over at midnight. */}
      <div className="space-y-5">{running.map((c) => <ChallengeCard key={`${c.id}:${today}`} challenge={c} today={today} compact />)}</div>
    </section>
  );
}

/** Active goals and how far along they are. Progress comes from what you log, so there is nothing to tick. */
export function TodayGoals({ goals, today }: { goals: GoalSummary[]; today: string }) {
  const active = goals.filter((g) => g.status === "active");
  if (active.length === 0) return null;
  return (
    <section aria-label="Goals">
      <CardHeader title="Goals" icon={Flag} action={<Open href="/goals" />} />
      <Rows>
        {active.slice(0, SHOWN).map((goal) => <li key={goal.id}><GoalLine goal={goal} today={today} /></li>)}
      </Rows>
      {active.length > SHOWN ? <Link href="/goals" className="flex min-h-11 items-center text-[0.8125rem] text-accent hover:underline">{active.length - SHOWN} more</Link> : null}
    </section>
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
    <Link href="/goals" className="press flex min-h-14 flex-col justify-center gap-2 py-2.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-[0.9375rem] font-medium">{goal.title}</span>
        <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{says}</span>
      </span>
      {now ? <Meter filled={pct} of={100} label={`${goal.title} progress`} /> : null}
    </Link>
  );
}

const Open = ({ href }: { href: string }) => <Link href={href} className="tap text-[0.8125rem] text-accent hover:underline">Open</Link>;
