import { CountUp } from "@/components/ui/count-up";
import { addDays, dateTitle, dayOfWeek } from "@/lib/dates";
import { WEEKDAY_LABELS } from "@/lib/habits-shared";
import { STORY_IDS } from "@/lib/story/types";
import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Archive, LogOut, Plus, Settings } from "lucide-react";
import { RankIcon } from "@/components/levels/rank-icon";
import { ExportDataCard } from "@/components/settings/export-data-card";
import { ART } from "@/components/story/art";
import { Scene } from "@/components/story/sprite";
import { CardHeader } from "@/components/ui/card";
import { Meter, Row, Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getLoggedKinds, getLoggingStreak } from "@/lib/queries/home";
import { STORIES } from "@/content/story";
import { getPlace } from "@/lib/queries/story";
import { getProgress } from "@/lib/queries/progress";
import { getNotesSummary } from "@/lib/queries/notes";
import { getTodayHabits } from "@/lib/queries/today";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Review" };

const STATS_WEEKS = 12, GOALS_SHOWN = 2;

/** The phone's step-back space: live widgets for what you review. Logging lives on Home and Track. */
export default async function MorePage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [week, goals, challenges, notes, habits, progress, story, kinds] = await Promise.all([
    settle("review-week", getLoggingStreak(user.id, today)),
    settle("review-goals", getGoalSummaries(user.id, today)),
    settle("review-challenges", getChallengeSummaries(user.id, today)),
    settle("review-notes", getNotesSummary(user.id)),
    settle("review-habits", getTodayHabits(user.id, today)),
    settle("review-levels", getProgress(user.id)),
    settle("review-story", getPlace(user.id)),
    settle("review-stats", getLoggedKinds(user.id, addDays(today, 1 - STATS_WEEKS * 7), today)),
  ]);
  const active = goals?.filter((g) => g.status === "active");
  const onTrack = active?.filter((g) => g.cadence?.progress.met || g.progress?.complete || g.progress?.onTrack).length ?? 0;
  const running = challenges?.filter((c) => c.attempt?.outcome === "in_progress");
  const best = habits?.filter((h) => h.currentStreak > 0).sort((a, b) => b.currentStreak - a.currentStreak)[0];
  const logged = week?.week.filter((d) => d.logged).length;
  const run = running?.[0], day = run ? run.progress?.currentDayIndex ?? run.durationDays : 0;
  const numbered = (active ?? []).flatMap((g) => { const p = g.cadence?.progress ?? g.progress; return p ? [{ id: g.id, title: g.title, pct: p.pct }] : []; }).slice(0, GOALS_SHOWN);
  // How much variety each week had: kinds of thing logged, day by day.
  const weekly = kinds && Array.from({ length: STATS_WEEKS }, (_, i) => { const from = addDays(today, 1 - (STATS_WEEKS - i) * 7), to = addDays(from, 6); return kinds.filter((k) => k.date >= from && k.date <= to).reduce((sum, k) => sum + k.others + Number(k.habit), 0); });
  const tallest = Math.max(1, ...(weekly ?? []));

  return (
    <div className="panels space-y-4">
      <div>
        <ModuleHeader title="Review" />

        <div className="mt-3 grid grid-cols-2 gap-3">
          <Widget wide focal href="/overview" label="Summary">
            {week ? <>
              <p className="mt-1 flex items-baseline gap-2 font-display font-bold"><span data-numeric className="text-5xl"><CountUp>{logged ?? 0}</CountUp></span><span className="text-lg">of 7 days logged</span></p>
              <ol className="mt-4 grid grid-cols-7 gap-1.5 px-1.5">
                {week.week.map((d, i) => (
                  <li key={d.date} className="text-center text-xs text-text-muted">
                    <span aria-hidden className="mb-1.5 block h-7 -skew-x-[14deg]"><span style={{ animationDelay: `${i * 90}ms` }} className={`block h-full ${d.logged ? "rise-in bg-accent" : "border border-border-strong"}`} /></span>
                    <span className={d.date === today ? "font-bold text-text" : undefined}>{WEEKDAY_LABELS[dayOfWeek(d.date)]}</span><span className="sr-only">{d.logged ? " logged" : " nothing logged"}</span>
                  </li>
                ))}
              </ol>
            </> : <Failed />}
          </Widget>

          <Widget href="/habits" label="Streaks">
            {habits ? <>
              <p className={`mt-1 font-display font-bold ${best ? "text-spark" : ""}`}><span data-numeric className="text-4xl"><CountUp>{best?.currentStreak ?? 0}</CountUp></span> <span className="text-base">{best?.streakUnit ?? "day"}{best?.currentStreak === 1 ? "" : "s"}</span></p>
              <p className="mt-1 text-[0.8125rem] text-text-muted">{best ? best.name : "One tick starts one"}</p>
            </> : <Failed />}
          </Widget>
          <Widget href="/levels" label="Levels">
            {progress ? <>
              <RankIcon level={progress.level} className="absolute right-2 bottom-2 size-16 text-accent opacity-35" />
              <p className="mt-1 font-display text-xl leading-10 font-bold">Level {progress.level}</p>
              <p className="mt-1 text-[0.8125rem] text-text-muted">{progress.title}</p>
            </> : <Failed />}
          </Widget>

          <Widget wide href="/challenges" add="/challenges/new" label="Challenges">
            {running ? (run ? <>
              <p className="mt-1 mb-2 flex items-baseline justify-between gap-3"><span className="min-w-0 truncate font-semibold">{run.name}</span><span data-numeric className="shrink-0 text-[0.8125rem] text-text-secondary">Day {day} of {run.durationDays}</span></p>
              <Meter filled={day} of={run.durationDays} label={`${run.name}, days in`} className="bg-habits" />
              {running.length > 1 ? <p className="mt-2 text-[0.8125rem] text-text-muted">{running.length - 1} more running</p> : null}
            </> : <p className="mt-1 text-[0.9375rem] text-text-secondary">None running. Start one.</p>) : <Failed />}
          </Widget>

          <Widget wide href="/goals" add="/goals/new" label="Goals">
            {active ? (active.length ? <>
              <p className="mt-1 text-[0.9375rem]"><span className="font-semibold">{`${active.length} active`}</span><span className="text-text-muted">, {onTrack} on track</span></p>
              {numbered.map((g) => (
                <div key={g.id} className="mt-3">
                  <p className="mb-1.5 flex justify-between gap-3 text-[0.8125rem] text-text-secondary"><span className="min-w-0 truncate">{g.title}</span><span data-numeric className="shrink-0">{Math.round(g.pct * 100)}%</span></p>
                  <Meter filled={Math.round(g.pct * 100)} of={100} label={`${g.title} progress`} />
                </div>
              ))}
            </> : <p className="mt-1 text-[0.9375rem] text-text-secondary">None yet. Set one.</p>) : <Failed />}
          </Widget>

          <Widget wide href="/story" label="Story" className="min-h-28 overflow-hidden">
            <span aria-hidden className="absolute inset-y-0 right-0 flex w-1/2 items-end [mask-image:linear-gradient(to_right,transparent,#000_45%)]"><Scene backdrop={ART[story?.at?.id ?? STORY_IDS[0]].backdrop} /></span>
            {story ? <div className="relative w-3/5">
              <p className="mt-2 font-display text-lg leading-snug font-bold">{story.at ? STORIES[story.at.id].title : "Three to choose from"}</p>
              <p className="mt-0.5 text-[0.8125rem] text-text-muted">{story.at ? `Chapter ${story.at.step}` : "What you do each day moves it on"}</p>
            </div> : <Failed />}
          </Widget>

          <Widget wide href="/stats" label="Stats">
            {weekly ? <>
              <span aria-hidden className="mt-3 flex h-16 items-end gap-1">{weekly.map((n, i) => <span key={i} className={`flex-1 rounded-t-[3px] ${i === weekly.length - 1 ? "bg-accent" : "bg-accent/35"}`} style={{ height: `max(3px, ${(n / tallest) * 100}%)` }} />)}</span>
              <p className="mt-2 text-[0.8125rem] text-text-muted">How much you logged, the last {STATS_WEEKS} weeks</p>
            </> : <Failed />}
          </Widget>

          <Widget wide href="/notes" add="/notes/new" label="Notes">
            {notes ? <>
              <p className="mt-1 text-[0.9375rem] font-semibold">{notes.count ? `${notes.count} written` : "None yet"}</p>
              {notes.latest ? <p className="mt-0.5 mr-10 truncate text-[0.8125rem] text-text-muted">Latest: {dateTitle(notes.latest)}</p> : null}
            </> : <Failed />}
          </Widget>
        </div>
      </div>

      <section>
        <CardHeader title="Account and data" />
        <p className="text-[0.8125rem] text-text-muted">{user.name || user.email}, {user.timezone}, {user.currency}</p>
        <Rows className="mt-1">
          <Row href="/settings" lead={<Settings className="size-5 text-text-muted" aria-hidden />} title="Settings" />
          <Row href="/storage" lead={<Archive className="size-5 text-text-muted" aria-hidden />} title="Storage" />
          <li className="pb-3"><ExportDataCard /></li>
          {process.env.ATLAS_DEVICE === "phone" ? null : <li><form action="/api/auth/logout" method="post">
            <button type="submit" className="press flex min-h-14 w-full items-center gap-3 text-[0.9375rem] font-medium"><LogOut className="size-5 text-text-muted" aria-hidden />Sign out</button>
          </form></li>}
        </Rows>
      </section>
    </div>
  );
}

const PLUS = "press grid size-11 shrink-0 place-items-center rounded-full text-text-secondary hover:bg-surface-3 hover:text-text";
const Failed = () => <p className="mt-1 text-[0.9375rem] text-text-secondary">Couldn&apos;t load</p>;

/** The whole box opens the page; the plus adds to it. What is inside is shaped by what it holds. */
function Widget({ href, add, label, wide, focal, className, children }: { href: string; add?: string; label: string; wide?: boolean; focal?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("press relative rounded-2xl border border-border-strong bg-surface p-4 focus-within:bg-surface-2 hover:bg-surface-2", wide && "col-span-2", focal && "cut-card p-5", className)}>
      <Link href={href} className="block w-fit text-[0.8125rem] text-text-muted after:absolute after:inset-0 after:z-[1] after:rounded-2xl">{label}</Link>
      {children}
      {add ? <Link href={add} aria-label={`Add to ${label.toLowerCase()}`} className={cn(PLUS, "absolute top-1 right-1 z-10")}><Plus className="size-5" /></Link> : null}
    </div>
  );
}
