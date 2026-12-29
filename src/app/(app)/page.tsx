import Link from "next/link";
import { DaySpine } from "@/components/day-spine";
import { DuelCard } from "@/components/today/duel-card";
import { BossCard } from "@/components/story/boss-card";
import { ART } from "@/components/story/art";
import { movesOf } from "@/components/story/moves";
import { FoeAlone, Skyline } from "@/components/story/sprite";
import { StoryLink } from "@/components/story/story-link";
import { HabitsCard } from "@/components/today/habits-card";
import { MoneyStrip } from "@/components/today/money-strip";
import { TodayChallenges, TodayGoals } from "@/components/today/plan-card";
import { TodayProjects } from "@/components/projects/project-card";
import { FocusCard } from "@/components/today/focus-card";
import { TodayTasksCard } from "@/components/today/tasks-card";
import { ScheduleCard } from "@/components/today/schedule-card";
import { HomeHeader } from "@/components/today/home-header";
import { SetupCard } from "@/components/today/setup-card";
import { UpdateReady } from "@/components/settings/updates-card";
import { getRecentlyDone } from "@/lib/queries/tasks";
import { getSetupSteps } from "@/lib/queries/setup";
import { QuickLog } from "@/components/today/quick-log";
import { SectionBoundary, SectionUnavailable } from "@/components/ui/section-boundary";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { settle } from "@/lib/settle";
import { LOCALE, parseDateString } from "@/lib/dates";
import {
  getSpineDays,
  getTodayHabits,
  userToday,
} from "@/lib/queries/today";
import {
  getMoneySnapshot,
  getTodayTasks,
} from "@/lib/queries/today-extras";
import { MODULES } from "@/config/modules";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { lineSeed, type Mood } from "@/lib/lines";
import { getLoggingStreak, getModuleGlances, type LoggingStreak } from "@/lib/queries/home";
import { getProgress } from "@/lib/queries/progress";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getProjectSummaries } from "@/lib/queries/projects";
import { getActiveStudySession } from "@/lib/queries/study";
import { getWorkouts } from "@/lib/queries/fitness";
import { getFoodDay } from "@/lib/queries/nutrition";
import { getStory } from "@/lib/queries/story";
import { getTodayScheduleEvents } from "@/lib/queries/calendar";

/**
 * Home answers, in order: where am I, what is still open today, what can I log,
 * then where everything else stands. Sections with nothing in them stay out of the way.
 */
export default async function TodayPage() {
  const user = await requireUser();
  if (process.env.ATLAS_DEVICE === "phone" && !user.name) redirect("/welcome");
  const today = userToday(user.timezone);

  const goalsLoad = getGoalSummaries(user.id, today); // Goals and Projects both need them
  // Each section loads on its own. One failing query shows a placeholder for
  // that section only; it must never take the others down with it.
  const [streak, days, progression, habits, challenges, goals, projects, money, tasks, study, workouts, food, schedule, glances, regular, steps, doneTasks, story] =
    await Promise.all([
      settle("streak", getLoggingStreak(user.id, today)),
      settle("spine", getSpineDays(user.id, today, 30)),
      settle("progression", getProgress(user.id)),
      settle("habits", getTodayHabits(user.id, today)),
      settle("challenges", getChallengeSummaries(user.id, today)),
      settle("goals", goalsLoad),
      settle("projects", getProjectSummaries(user.id, goalsLoad)),
      settle("money", getMoneySnapshot(user.id, today, user.currency)),
      settle("tasks", getTodayTasks(user.id, today)),
      // A study session is legitimately null when none is active, so a failed
      // load is tracked separately from "no session".
      settle("focus", getActiveStudySession(user.id).then((value) => ({ value }))),
      settle("fitness", getWorkouts(user.id, { limit: 1 })),
      settle("food", getFoodDay(user.id, today)),
      settle("schedule", getTodayScheduleEvents(user.id, user.timezone, today)),
      settle("glances", getModuleGlances(user.id, today)),
      settle("regular", getRegularMoney(user.id, today)),
      settle("guide", getSetupSteps(user.id)),
      settle("done", getRecentlyDone(user.id, user.timezone, today)),
      settle("story", getStory(user.id, today)),
    ]);

  const strikes = [
    ...(tasks ?? []).map(() => 0), ...(doneTasks ?? []).map(() => 1),
    ...(challenges ?? []).filter((c) => c.attempt?.outcome === "in_progress" && c.progress?.currentDayIndex && !c.progress.mustRestart)
      .flatMap((c) => c.rules.map((r) => (c.todayLogs.some((l) => l.ruleId === r.id && l.done) ? 1 : 0))),
  ];

  // A boss takes the place of the day's opponent until it falls.
  const now = story?.now, boss = now?.next.state === "boss" ? now.boss : null, foe = now && boss ? ART[now.id].foes[boss.id] : null;

  return (
    <div className="space-y-5">
      <SectionBoundary name="Streak">
        <div className="relative isolate">
        {now ? <Skyline backdrop={ART[now.id].backdrop} /> : null}
        <HomeHeader
          greeting={`${partOfDay(user.timezone)}${user.name ? `, ${user.name.split(" ")[0]}` : ""}`}
          date={longDate(today)}
          streak={streak}
          seed={lineSeed()}
          mood={moodOf(streak, habits)}
          level={progression ? { level: progression.level, title: progression.title, freeDays: progression.freeDays, left: Math.max(0, progression.xpForLevel - progression.xpIntoLevel) } : null}
        />
        </div>
      </SectionBoundary>
      <UpdateReady />

      {habits && progression ? (
        <SectionBoundary name="Opponent">
          {boss && foe ? (
            <BossCard initial={{ habits, progression }} others={boss.others} fight={boss.fight} name={boss.name} says={boss.says} moves={movesOf(foe)} today={today} userId={user.id}><FoeAlone foe={foe} /></BossCard>
          ) : <DuelCard initial={{ habits, progression }} others={strikes} today={today} userId={user.id} />}
        </SectionBoundary>
      ) : null}
      {now?.next.state === "ready" ? <StoryLink title={`Chapter ${now.step + 1} is ready`} detail="Your story goes on" />
        : story && !story.story && habits?.length ? <StoryLink title="There is a story here" detail="Three to choose from. What you do each day moves it on." dismiss /> : null}

      {habits && progression ? <SectionBoundary name="Habits"><HabitsCard initial={{ habits, progression }} today={today} userId={user.id} /></SectionBoundary> : <SectionUnavailable name="Habits" />}
      {challenges ? <SectionBoundary name="Challenges"><TodayChallenges challenges={challenges} today={today} /></SectionBoundary> : <SectionUnavailable name="Challenges" />}
      {/* An empty list has nothing to say here; the Track page always has the way in. */}
      {tasks ? (tasks.length ? <SectionBoundary name="Tasks"><TodayTasksCard tasks={tasks} today={today} /></SectionBoundary> : null) : <SectionUnavailable name="Tasks" />}
      {schedule ? (schedule.length ? <SectionBoundary name="Schedule"><ScheduleCard events={schedule} /></SectionBoundary> : null) : <SectionUnavailable name="Schedule" />}
      {study ? (study.value ? <SectionBoundary name="Focus"><FocusCard session={study.value} /></SectionBoundary> : null) : <SectionUnavailable name="Focus" />}
      {steps ? <SetupCard done={steps.filter((s) => s.done).length} total={steps.length} next={steps.find((s) => !s.done)?.title ?? null} /> : null}
      <QuickLog today={today} />
      {money ? <SectionBoundary name="Money"><MoneyStrip snapshot={money} today={today} regular={regular} /></SectionBoundary> : <SectionUnavailable name="Money" />}
      {projects ? <SectionBoundary name="Projects"><TodayProjects projects={projects} today={today} /></SectionBoundary> : <SectionUnavailable name="Projects" />}
      {goals ? <SectionBoundary name="Goals"><TodayGoals goals={goals} today={today} /></SectionBoundary> : <SectionUnavailable name="Goals" />}

      <section aria-labelledby="glance">
        <h2 id="glance" className="mb-2 text-sm font-semibold text-text-secondary">At a glance</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Glance href="/food/log" icon={MODULES.food} value={food ? (food.totals.totals.kcal ? `${Math.round(food.totals.totals.kcal)} kcal` : "Nothing yet") : null} detail="Eaten today" />
          <Glance href={workouts?.[0] ? `/fitness/${workouts[0].id}` : "/fitness"} icon={MODULES.fitness} value={workouts ? workouts[0]?.name ?? "No workouts" : null} detail={glances?.fitness ?? "Write one down"} />
          {/* Only what you actually use; the rest is a tap away on Track. */}
          {(["study", "tasks", "media", "hobbies", "photos", "meditation", "practice", "ideas"] as const).filter((key) => !glances || glances[key]).slice(0, 6).map((key) => <Glance key={key} href={MODULES[key].href} icon={MODULES[key]} value={glances ? glances[key] : null} detail={MODULES[key].label} />)}
        </ul>
      </section>

      {days ? <SectionBoundary name="Timeline"><DaySpine days={days} today={today} /></SectionBoundary> : <SectionUnavailable name="Timeline" />}
    </div>
  );
}

function Glance({ href, icon: m, value, detail }: { href: string; icon: (typeof MODULES)[keyof typeof MODULES]; value: string | null; detail: string }) {
  return (
    <li>
      <Link href={href} className="press flex h-full min-h-16 items-center gap-3 rounded-card bg-surface px-3 py-2.5">
        <m.icon className="size-5 shrink-0" style={{ color: `var(--f-${m.family})` }} aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{value ?? "Couldn't load"}</span>
          <span className="block truncate text-xs text-text-muted">{detail}</span>
        </span>
      </Link>
    </li>
  );
}

/** Which kind of line suits right now. A gap gets a welcome back, never a telling off. */
function moodOf(streak: LoggingStreak | null, habits: { progress: number; resting: boolean }[] | null): Mood {
  const due = habits?.filter((h) => !h.resting) ?? [];
  if (habits?.length && !due.length) return "rest";
  if (due.length && due.every((h) => h.progress >= 1)) return "done";
  if (streak?.week.at(-1)?.logged) return "going";
  return streak && !streak.current && streak.best > 1 ? "back" : "open";
}

function partOfDay(timezone: string) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: timezone }).format(new Date()));
  return hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function longDate(date: string) {
  // Built from parts, never `new Date(string)` — that shifts across UTC.
  const { year, month, day } = parseDateString(date);
  return new Date(year, month - 1, day).toLocaleDateString(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
