import Link from "next/link";
import { ChevronLeft, ChevronRight, LayoutDashboard } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { Quote } from "@/components/ui/quote";
import { SectionUnavailable } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import { diffDays, isValidDateString, monthLabel, shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { doneList, moodSplit, PERIODS, periodFor, type PeriodKind } from "@/lib/overview";
import { getLoggedDays } from "@/lib/queries/home";
import { getActiveDays, getDone, getMeasures, getMoney, getMood, getSlips } from "@/lib/queries/overview";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Summary" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ period?: string; date?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const q = await searchParams;
  const kind: PeriodKind = q.period && Object.hasOwn(PERIODS, q.period) ? (q.period as PeriodKind) : "week";
  const anchor = q.date && isValidDateString(q.date) && q.date <= today ? q.date : today;
  const p = periodFor(kind, anchor);
  const to = p.to > today ? today : p.to;
  const step = (d: string) => `/overview?period=${kind}&date=${d}`;

  const [active, mood, money, slips, measures, done, days] = await Promise.all([
    settle("overview-active", getActiveDays(user.id, p.from, to)),
    settle("overview-mood", getMood(user.id, p.from, to)),
    settle("overview-money", getMoney(user.id, p.from, to)),
    settle("overview-slips", getSlips(user.id, p.from, to)),
    settle("overview-measures", getMeasures(user.id, p.from, to)),
    settle("overview-done", getDone(user.id, p.from, to, user.timezone)),
    settle("overview-days", getLoggedDays(user.id, to)),
  ]);

  const splits = active && mood
    ? ([["workout", "workout days"], ["study_session", "focus-session days"], ["habit_log", "days you logged a habit"], ["food_entry", "days you logged food"]] as const)
        .map(([src, label]) => ({ label, split: moodSplit(mood.mood, active.get(src) ?? new Set()) })).filter((s) => s.split)
    : [];
  const avg = (m: Map<string, number>) => (m.size ? Math.round(([...m.values()].reduce((a, b) => a + b, 0) / m.size) * 10) / 10 : null);

  const list = done && doneList(done);
  const inPeriod = days?.filter((d) => d >= p.from);
  const length = diffDays(to, kind === "all" ? days?.[0] ?? to : p.from) + 1;
  const label = { day: p.from === today ? "Today" : shortDate(p.from, { relativeTo: today }), week: `${shortDate(p.from)} – ${shortDate(p.to)}`, month: monthLabel(p.from), year: p.from.slice(0, 4), all: "" }[kind];

  return (
    <div>
      <header className="pt-2 pb-1">
        <div className="flex items-center gap-2"><LayoutDashboard className="size-5 text-accent" aria-hidden /><h1 className="font-display text-3xl font-bold">Summary</h1></div>
      </header>
      <nav className="mt-3 flex flex-wrap gap-1.5 text-sm" aria-label="Period">
        {(Object.keys(PERIODS) as PeriodKind[]).map((k) => <Link key={k} href={`/overview?period=${k}&date=${anchor}`} aria-current={kind === k ? "page" : undefined} className={chip(kind === k)}>{PERIODS[k]}</Link>)}
      </nav>
      {kind === "all" ? null : (
        <nav className="mt-2 flex items-center justify-between" aria-label="Step">
          <Link href={step(p.prev)} aria-label="Previous" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronLeft className="size-5" /></Link>
          <span className="text-sm font-medium">{label}</span>
          {p.next <= today ? <Link href={step(p.next)} aria-label="Next" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronRight className="size-5" /></Link> : <span className="size-11" />}
        </nav>
      )}

      <div className="mt-4 space-y-3">
        {list ? (
          <Card aria-labelledby="done" className="overflow-hidden p-0">
            <div className="p-4 pb-3">
              <h2 id="done" className="font-medium">What you&apos;ve done</h2>
              {inPeriod?.length && length > 1 ? <p className="mt-0.5 text-sm text-text-secondary">You logged something on {inPeriod.length} of {length} days.</p> : null}
              {list.length || inPeriod?.length ? null : <><p className="mt-1 text-sm text-text-muted">Nothing here yet. What you finish shows up.</p><Quote mood="open" seed={p.from} className="mt-3" /></>}
            </div>
            {list.length ? (
              <ul className="divide-y divide-border border-t border-border">
                {list.map((d) => (
                  <li key={d.key}>
                    <Link href={d.href} className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm transition-colors hover:bg-surface-2">
                      <d.icon className="size-4 shrink-0 text-accent" aria-hidden /><span className="min-w-0 flex-1">{d.label}</span><span className="shrink-0 font-medium">{d.value}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ) : <SectionUnavailable name="What you've done" />}

        {money ? (
          <Card><h2 className="mb-1 font-medium">Money</h2>
            <p className="text-sm">In {formatMoney(money.incomeMinor, { currency: user.currency })} · out {formatMoney(-money.spendMinor, { currency: user.currency })} · net {formatMoney(money.netMinor, { currency: user.currency })}. Transfers between your accounts aren&apos;t counted.</p>
          </Card>
        ) : <SectionUnavailable name="Money" />}

        {slips ? (
          slips.slips ? (
            <Card><h2 className="mb-1 font-medium">Slips</h2>
              <div className="text-sm text-text-secondary">
                <p>{slips.slips} slip{slips.slips === 1 ? "" : "s"} on habits you&apos;re breaking. Most on {DAYS[slips.byWeekday.indexOf(Math.max(...slips.byWeekday))]}.</p>
                {slips.triggers.length ? <p>Triggers you named: {slips.triggers.map((t) => `${t.key} (${t.count})`).join(", ")}.</p> : null}
                {slips.moods.length ? <p>Mood at the time: {slips.moods.map((t) => `${t.key} (${t.count})`).join(", ")}.</p> : null}
              </div>
            </Card>
          ) : null
        ) : <SectionUnavailable name="Slips" />}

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
