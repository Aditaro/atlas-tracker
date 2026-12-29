import { lens } from "@/config/modules";
import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Activity, ChevronLeft, ChevronRight, Smile, Undo2, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Row, Rows, Tile } from "@/components/ui/rows";
import { Quote } from "@/components/ui/quote";
import { SectionUnavailable } from "@/components/ui/section-boundary";
import { requireUser } from "@/lib/auth";
import { diffDays, isValidDateString, monthLabel, shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { doneList, doneSentence, moodSplit, PERIODS, periodFor, type PeriodKind } from "@/lib/overview";
import { getLoggedDays } from "@/lib/queries/home";
import { getActiveDays, getDone, getMeasures, getMoney, getMood, getSlips } from "@/lib/queries/overview";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Summary" };
const DAYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];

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

  const amount = (minor: number) => formatMoney(minor, { currency: user.currency });

  return (
    <div>
      <ModuleHeader module={lens("overview")} />
      <nav className="segs mt-3" aria-label="Period">
        {(Object.keys(PERIODS) as PeriodKind[]).map((k) => <Link key={k} href={`/overview?period=${k}&date=${anchor}`} aria-current={kind === k ? "page" : undefined}>{PERIODS[k]}</Link>)}
      </nav>
      {kind === "all" ? null : (
        <nav className="mt-2 flex items-center justify-between" aria-label="Step">
          <Link href={step(p.prev)} aria-label="Previous" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronLeft className="size-5" /></Link>
          <span className="text-[0.9375rem] font-medium">{label}</span>
          {p.next <= today ? <Link href={step(p.next)} aria-label="Next" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronRight className="size-5" /></Link> : <span className="size-11" />}
        </nav>
      )}

      <div className="panels mt-3 space-y-4">
        {done && list ? (
          <div>
            <Card aria-labelledby="done" className="cut-card p-5">
              <h2 id="done" className="text-[0.8125rem] font-medium text-text-muted">What you&apos;ve done</h2>
              {list.length ? <p className="mt-1 font-display text-2xl leading-snug font-bold text-pretty">{doneSentence(done)}</p> : null}
              {inPeriod?.length && length > 1 ? <p className="mt-2 text-[0.9375rem] text-text-secondary">You logged something on {inPeriod.length} of {length} days.</p> : null}
              {list.length || inPeriod?.length ? null : <><p className="mt-1 font-display text-xl font-bold">Nothing here yet</p><p className="mt-1 text-[0.9375rem] text-text-secondary">What you finish shows up here.</p><Quote mood="open" seed={p.from} className="mt-4" /></>}
              {list.length ? (
                <Rows className="mt-4 -mb-2">
                  {list.map((d) => (
                    <li key={d.key}>
                      <Link href={d.href} className="press flex min-h-14 items-center gap-3 py-2 text-[0.9375rem]">
                        <Tile icon={d.icon} family={d.family} /><span className="min-w-0 flex-1 font-medium">{d.label}</span><span data-numeric className="shrink-0 font-semibold">{d.value}</span>
                      </Link>
                    </li>
                  ))}
                </Rows>
              ) : null}
            </Card>
          </div>
        ) : <SectionUnavailable name="What you've done" />}

        {money ? (
          <section>
            <CardHeader title="Money" icon={Wallet} accent="money" />
            {money.incomeMinor || money.spendMinor ? <>
              <p className="text-[0.9375rem] text-pretty">You spent <strong data-numeric>{amount(-money.spendMinor)}</strong> and <strong data-numeric>{amount(money.incomeMinor)}</strong> came in. {money.netMinor >= 0 ? <>That leaves <strong data-numeric>{amount(money.netMinor)}</strong>.</> : <>That&apos;s <strong data-numeric>{amount(-money.netMinor)}</strong> more than came in.</>}</p>
              <p className="mt-1 text-[0.8125rem] text-text-muted">Transfers between your accounts aren&apos;t counted.</p>
            </> : <p className="text-[0.9375rem] text-text-muted">No money in or out.</p>}
          </section>
        ) : <SectionUnavailable name="Money" />}

        {slips ? (
          slips.slips ? (
            <section>
              <CardHeader title="Slips" icon={Undo2} accent="habits" />
              <div className="space-y-1 text-[0.9375rem] text-text-secondary">
                <p>{slips.slips} slip{slips.slips === 1 ? "" : "s"} on habits you&apos;re breaking, most on {DAYS[slips.byWeekday.indexOf(Math.max(...slips.byWeekday))]}.</p>
                {slips.triggers.length ? <p>Triggers you named: {slips.triggers.map((t) => `${t.key} (${t.count})`).join(", ")}.</p> : null}
                {slips.moods.length ? <p>Mood at the time: {slips.moods.map((t) => `${t.key} (${t.count})`).join(", ")}.</p> : null}
              </div>
            </section>
          ) : null
        ) : <SectionUnavailable name="Slips" />}

        {measures ? (
          measures.length ? (
            <section>
              <CardHeader title="Measures" icon={Activity} accent="body" />
              <Rows>{measures.map((m) => <Row key={m.name} title={m.name} detail={m.count > 1 && m.first !== m.last ? `Was ${m.first}` : undefined} end={`${m.last} ${m.unit ?? ""}`} />)}</Rows>
            </section>
          ) : null
        ) : <SectionUnavailable name="Measures" />}

        {mood ? (
          <section>
            <CardHeader title="Mood and energy" icon={Smile} accent="mind" />
            {mood.mood.size ? (
              <>
                <p className="text-[0.9375rem]">Your mood averaged <strong data-numeric>{avg(mood.mood)}</strong> out of 5{mood.energy.size ? <> and your energy <strong data-numeric>{avg(mood.energy)}</strong></> : null}, over {mood.mood.size} journal day{mood.mood.size === 1 ? "" : "s"}.</p>
                {splits.length ? (
                  <>
                    <Rows className="mt-2">{splits.map((s) => <Row key={s.label} title={`${s.split!.withAvg} on ${s.label}`} detail={`${s.split!.withoutAvg} on other days, from ${s.split!.withDays} and ${s.split!.withoutDays} days`} />)}</Rows>
                    <p className="mt-2 text-[0.8125rem] text-text-muted">These show what went together, not what caused what.</p>
                  </>
                ) : <p className="mt-1 text-[0.8125rem] text-text-muted">Comparisons appear once there are at least 3 days with and without an activity.</p>}
              </>
            ) : <p className="text-[0.9375rem] text-text-muted">No mood logged in this period. Set it when you write a journal entry.</p>}
          </section>
        ) : <SectionUnavailable name="Mood" />}
      </div>
    </div>
  );
}
