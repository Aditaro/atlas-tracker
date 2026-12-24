import Link from "next/link";
import { ChevronLeft, ChevronRight, LayoutDashboard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SectionUnavailable } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import { isValidDateString, monthLabel, shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { moodSplit, periodFor } from "@/lib/overview";
import { getActiveDays, getHabitsAndBreaks, getMeasures, getMindTime, getMoney, getMood } from "@/lib/queries/overview";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Overview" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ period?: string; date?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const q = await searchParams;
  const kind = q.period === "month" ? "month" : "week";
  const anchor = q.date && isValidDateString(q.date) && q.date <= today ? q.date : today;
  const p = periodFor(kind, anchor);
  const to = p.to > today ? today : p.to;
  const step = (d: string) => `/overview?period=${kind}&date=${d}`;

  const [active, mood, money, habits, measures, mind] = await Promise.all([
    settle("overview-active", getActiveDays(user.id, p.from, to)),
    settle("overview-mood", getMood(user.id, p.from, to)),
    settle("overview-money", getMoney(user.id, p.from, to)),
    settle("overview-habits", getHabitsAndBreaks(user.id, p.from, to)),
    settle("overview-measures", getMeasures(user.id, p.from, to)),
    settle("overview-mind", getMindTime(user.id, p.from, to, user.timezone)),
  ]);

  const splits = active && mood
    ? ([["workout", "workout days"], ["study_session", "focus-session days"], ["habit_log", "days you logged a habit"], ["food_entry", "days you logged food"]] as const)
        .map(([src, label]) => ({ label, split: moodSplit(mood.mood, active.get(src) ?? new Set()) })).filter((s) => s.split)
    : [];
  const avg = (m: Map<string, number>) => (m.size ? Math.round(([...m.values()].reduce((a, b) => a + b, 0) / m.size) * 10) / 10 : null);

  return (
    <div>
      <header className="pt-2 pb-1">
        <div className="flex items-center gap-2"><LayoutDashboard className="size-5 text-accent" aria-hidden /><h1 className="font-display text-3xl font-bold">Overview</h1></div>
      </header>
      <div className="mt-3 flex items-center justify-between gap-2">
        <nav className="flex gap-1 text-sm" aria-label="Period">
          {(["week", "month"] as const).map((k) => <Link key={k} href={`/overview?period=${k}&date=${anchor}`} className={`rounded-full border px-3 py-1 capitalize ${kind === k ? "border-accent text-accent" : "border-border"}`}>{k}</Link>)}
        </nav>
        <nav className="flex items-center gap-1" aria-label="Step">
          <Link href={step(p.prev)} aria-label="Previous" className="rounded-card border border-border p-2"><ChevronLeft className="size-4" /></Link>
          <span className="px-2 text-sm font-medium">{kind === "month" ? monthLabel(p.from) : `${shortDate(p.from)} – ${shortDate(p.to)}`}</span>
          {p.next <= today ? <Link href={step(p.next)} aria-label="Next" className="rounded-card border border-border p-2"><ChevronRight className="size-4" /></Link> : <span className="p-2 opacity-25"><ChevronRight className="size-4" /></span>}
        </nav>
      </div>
      <p className="mt-2 text-sm text-text-muted">Everything below is worked out from what you logged. Where there&apos;s no data, nothing is shown rather than guessed.</p>

      <div className="mt-4 space-y-3">
        {habits ? (
          <Card><h2 className="mb-1 font-medium">Habits</h2>
            <p className="text-sm">{habits.buildLogs} check-ins across {habits.buildDays} day{habits.buildDays === 1 ? "" : "s"}.</p>
            {habits.slips > 0 ? (
              <div className="mt-2 text-sm text-text-secondary">
                <p>{habits.slips} slip{habits.slips === 1 ? "" : "s"} on habits you&apos;re breaking. Most on {DAYS[habits.byWeekday.indexOf(Math.max(...habits.byWeekday))]}.</p>
                {habits.triggers.length ? <p>Triggers you named: {habits.triggers.map((t) => `${t.key} (${t.count})`).join(", ")}.</p> : null}
                {habits.moods.length ? <p>Mood at the time: {habits.moods.map((t) => `${t.key} (${t.count})`).join(", ")}.</p> : null}
              </div>
            ) : <p className="mt-1 text-sm text-text-muted">No slips logged.</p>}
          </Card>
        ) : <SectionUnavailable name="Habits" />}

        {mind ? (
          <Card><h2 className="mb-1 font-medium">Time and focus</h2>
            <p className="text-sm">{mind.tasksDone} tasks done · {mind.focusMinutes} min focused · {mind.meditationMinutes} min meditating ({mind.meditationSessions} session{mind.meditationSessions === 1 ? "" : "s"}).</p>
          </Card>
        ) : <SectionUnavailable name="Time and focus" />}

        {money ? (
          <Card><h2 className="mb-1 font-medium">Money</h2>
            <p className="text-sm">In {formatMoney(money.incomeMinor, { currency: user.currency })} · out {formatMoney(-money.spendMinor, { currency: user.currency })} · net {formatMoney(money.netMinor, { currency: user.currency })}. Transfers between your accounts aren&apos;t counted.</p>
          </Card>
        ) : <SectionUnavailable name="Money" />}

        {measures ? (
          measures.length ? (
            <Card><h2 className="mb-1 font-medium">Measures</h2>
              <ul className="text-sm">{measures.map((m) => <li key={m.name} className="flex justify-between"><span>{m.name}</span><span>{m.count > 1 ? `${m.first} → ${m.last}` : m.last} {m.unit ?? ""}</span></li>)}</ul>
            </Card>
          ) : null
        ) : <SectionUnavailable name="Measures" />}

        {mood ? (
          <Card><h2 className="mb-1 font-medium">Mood and energy</h2>
            {mood.mood.size ? (
              <>
                <p className="text-sm">Average mood {avg(mood.mood)}/5{mood.energy.size ? ` · energy ${avg(mood.energy)}/5` : ""} over {mood.mood.size} journal day{mood.mood.size === 1 ? "" : "s"}.</p>
                {splits.length ? (
                  <ul className="mt-2 space-y-1 text-sm text-text-secondary">
                    {splits.map((s) => <li key={s.label}>On {s.label}: mood {s.split!.withAvg} vs {s.split!.withoutAvg} on other days ({s.split!.withDays} vs {s.split!.withoutDays} days).</li>)}
                  </ul>
                ) : <p className="mt-1 text-xs text-text-muted">Comparisons appear once there are at least 3 days with and without an activity.</p>}
                {splits.length ? <p className="mt-2 text-xs text-text-muted">These show what went together, not what caused what.</p> : null}
              </>
            ) : <p className="text-sm text-text-muted">No mood logged in this period. Set it when you write a journal entry.</p>}
          </Card>
        ) : <SectionUnavailable name="Mood" />}
      </div>
    </div>
  );
}
