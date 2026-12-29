import { dateTitle } from "@/lib/dates";
import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Archive, BarChart3, BookOpen, Flag, Flame, LayoutDashboard, LogOut, NotebookPen, Plus, Repeat, Settings, Shield } from "lucide-react";
import { ExportDataCard } from "@/components/settings/export-data-card";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getLoggingStreak } from "@/lib/queries/home";
import { STORIES } from "@/content/story";
import { getPlace } from "@/lib/queries/story";
import { getProgress } from "@/lib/queries/progress";
import { getNotesSummary } from "@/lib/queries/notes";
import { getTodayHabits } from "@/lib/queries/today";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Review" };

/** The phone's step-back space: live widgets for what you review. Logging lives on Home and Track. */
export default async function MorePage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [week, goals, challenges, notes, habits, progress, story] = await Promise.all([
    settle("review-week", getLoggingStreak(user.id, today)),
    settle("review-goals", getGoalSummaries(user.id, today)),
    settle("review-challenges", getChallengeSummaries(user.id, today)),
    settle("review-notes", getNotesSummary(user.id)),
    settle("review-habits", getTodayHabits(user.id, today)),
    settle("review-levels", getProgress(user.id)),
    settle("review-story", getPlace(user.id)),
  ]);
  const active = goals?.filter((g) => g.status === "active");
  const onTrack = active?.filter((g) => g.cadence?.progress.met || g.progress?.complete || g.progress?.onTrack).length ?? 0;
  const running = challenges?.filter((c) => c.attempt?.outcome === "in_progress");
  const best = habits?.filter((h) => h.currentStreak > 0).sort((a, b) => b.currentStreak - a.currentStreak)[0];
  const logged = week?.week.map((d) => d.logged);

  return (
    <div className="space-y-6">
      <div>
        <ModuleHeader title="Review" />
        <p className="mt-1 text-sm text-text-secondary">Step back, adjust a plan, or take your data with you.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Widget wide href="/overview" icon={LayoutDashboard} label="Summary" value={logged ? `${logged.filter(Boolean).length} of 7 days logged` : null} detail="What you've done so far">
          {logged ? (
            <span aria-hidden className="mt-3 flex gap-1.5">
              {logged.map((on, i) => <span key={i} className={`h-2 flex-1 rounded-full ${on ? "bg-spark" : "bg-surface-3"}`} />)}
            </span>
          ) : null}
        </Widget>
        <Widget href="/goals" add="/goals/new" icon={Flag} label="Goals" value={active ? (active.length ? `${active.length} active` : "None yet") : null} detail={active?.length ? `${onTrack} on track` : "Set one"} />
        <Widget href="/challenges" add="/challenges/new" icon={Flame} label="Challenges" value={running ? (running.length ? `Day ${running[0].progress?.currentDayIndex ?? running[0].durationDays} of ${running[0].durationDays}` : "None running") : null} detail={running?.length ? (running.length > 1 ? `${running[0].name} and ${running.length - 1} more` : running[0].name) : "Start one"} />
        <Widget href="/habits" icon={Repeat} label="Streaks" value={habits ? (best ? `${best.currentStreak} ${best.streakUnit}${best.currentStreak === 1 ? "" : "s"}` : "None running") : null} detail={best ? best.name : "One tick starts one"} />
        <Widget href="/levels" icon={Shield} label="Levels" value={progress ? `Level ${progress.level}` : null} detail={progress ? `${progress.title}, ${progress.freeDays} free day${progress.freeDays === 1 ? "" : "s"}` : undefined} />
        <Widget wide href="/story" icon={BookOpen} label="Story" value={story ? (story.at ? STORIES[story.at.id].title : "Three to choose from") : null} detail={story?.at ? `Chapter ${story.at.step}` : "What you do each day moves it on"} />
        <Widget wide href="/stats" icon={BarChart3} label="Stats" value="Trends" detail="Habits, body, money, tasks" />
        <Widget wide href="/notes" add="/notes/new" icon={NotebookPen} label="Notes" value={notes ? (notes.count ? `${notes.count} note${notes.count === 1 ? "" : "s"}` : "None yet") : null} detail={notes?.latest ? `Latest: ${dateTitle(notes.latest)}` : "Write one"} />
      </div>

      <Card>
        <h2 className="text-sm font-semibold text-text-secondary">Account and data</h2>
        <p className="mt-3 text-sm font-medium">{user.name || user.email}</p>
        <p className="mt-0.5 text-xs text-text-muted">{user.timezone} · {user.currency}</p>
        <Link href="/settings" className="mt-2 flex min-h-11 items-center gap-2 text-sm text-text-secondary hover:text-text"><Settings className="size-4" />Settings</Link>
        <Link href="/storage" className="flex min-h-11 items-center gap-2 text-sm text-text-secondary hover:text-text"><Archive className="size-4" />Storage</Link>
        <ExportDataCard />
        {process.env.ATLAS_DEVICE === "phone" ? null : <form action="/api/auth/logout" method="post" className="mt-2">
          <button type="submit" className="flex min-h-11 items-center gap-2 text-sm text-text-secondary hover:text-text"><LogOut className="size-4" />Sign out</button>
        </form>}
      </Card>
    </div>
  );
}

/** The whole box opens the page; the plus adds to it. A failed load says so and still opens. */
function Widget({ href, add, icon: Icon, label, value, detail, wide, children }: { href: string; add?: string; icon: typeof Flag; label: string; value: string | null; detail?: string; wide?: boolean; children?: React.ReactNode }) {
  return (
    <div className={`relative press flex min-h-32 flex-col rounded-card bg-surface p-4 transition-colors focus-within:bg-surface-2 hover:bg-surface-2 ${wide ? "col-span-2" : ""}`}>
      <Link href={href} className="flex items-center gap-2 text-sm text-text-secondary after:absolute after:inset-0 after:rounded-card">
        <Icon className="size-4 text-accent" aria-hidden />{label}
      </Link>
      <p className="mt-auto pt-4 font-display text-lg leading-snug font-semibold">{value ?? "Couldn't load"}</p>
      {value && detail ? <p className="mt-0.5 truncate text-xs text-text-muted">{detail}</p> : null}
      {children}
      {add ? <Link href={add} aria-label={`Add to ${label.toLowerCase()}`} className="absolute top-1.5 right-1.5 z-10 grid size-11 place-items-center rounded-full text-text-secondary hover:bg-surface-3 hover:text-text"><Plus className="size-5" /></Link> : null}
    </div>
  );
}
