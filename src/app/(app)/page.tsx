import Link from "next/link";
import { Fragment } from "react";
import { SlidersHorizontal } from "lucide-react";
import { ComingUp } from "@/components/calendar/upcoming-events";
import { MusclesWorked } from "@/components/fitness/body-figures";
import { TodayGoals as FoodGoals } from "@/components/food/daily-goals";
import { MediaGrid, type MediaCardRow } from "@/components/media/media-grid";
import { MeasureRow } from "@/components/metrics/measure-row";
import { buttonVariants } from "@/components/ui/button";
import { Rows } from "@/components/ui/rows";
import { DaySpine } from "@/components/day-spine";
import { DuelCard } from "@/components/today/duel-card";
import { BossCard } from "@/components/story/boss-card";
import { ART } from "@/components/story/art";
import { movesOf } from "@/components/story/moves";
import { FoeAlone, Skyline } from "@/components/story/sprite";
import { StoryLink } from "@/components/story/story-link";
import { CardHeader } from "@/components/ui/card";
import { HabitsCard } from "@/components/today/habits-card";
import { MoneyStrip } from "@/components/today/money-strip";
import { TodayChallenges, TodayGoals } from "@/components/today/plan-card";
import { TodayProjects } from "@/components/projects/project-card";
import { FocusCard } from "@/components/today/focus-card";
import { TodayTasksCard } from "@/components/today/tasks-card";
import { ScheduleCard } from "@/components/today/schedule-card";
import { HomeHeader } from "@/components/today/home-header";
import { SetupCard } from "@/components/today/setup-card";
import { CopyLate } from "@/components/settings/daily-copy";
import { UpdateReady } from "@/components/settings/updates-card";
import { getRecentlyDone } from "@/lib/queries/tasks";
import { getSetupSteps } from "@/lib/queries/setup";
import { QuickLog } from "@/components/today/quick-log";
import { SectionBoundary, SectionUnavailable } from "@/components/ui/section-boundary";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { homeParts, type HomePart } from "@/lib/home-parts";
import { getMediaList } from "@/lib/queries/media";
import { getMeasureGoals, getMeasureRuns, listSeries } from "@/lib/queries/metrics";
import { settle } from "@/lib/settle";
import { addDays, LOCALE, parseDateString, startOfWeek } from "@/lib/dates";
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
import { getHomeParts, getLoggingStreak, getModuleGlances, type LoggingStreak } from "@/lib/queries/home";
import { getProgress } from "@/lib/queries/progress";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getProjectSummaries } from "@/lib/queries/projects";
import { getActiveStudySession } from "@/lib/queries/study";
import { getMuscleSets, getWorkouts } from "@/lib/queries/fitness";
import { getFoodDay, getMacroWeek, getTargets } from "@/lib/queries/nutrition";
import { getStory } from "@/lib/queries/story";
import { getScheduleEvents, getSpecialDays, getTodayScheduleEvents } from "@/lib/queries/calendar";

/** Enough for a look. The rest is on their own pages. */
const MEASURES = 4, WATCHING = 3;

/**
 * Home answers, in order: where am I, what is still open today, what can I log,
 * then where everything else stands. That is how it starts: each person
 * picks the parts and their order (src/lib/home-parts.ts). Sections with nothing in them stay out of the way.
 */
export default async function TodayPage() {
  const user = await requireUser();
  if (process.env.ATLAS_DEVICE === "phone" && !user.name) redirect("/welcome");
  const today = userToday(user.timezone);

  // Only what is on Home is asked for. If the list itself won't load, Home is the way it started.
  const { on } = homeParts((await settle("home", getHomeParts(user.id))) ?? []);
  const load = <T,>(part: HomePart | HomePart[], label: string, read: () => Promise<T>) => ([part].flat().some((p) => on.includes(p)) ? settle(label, read()) : null);

  const goalsLoad = on.includes("goals") || on.includes("projects") ? getGoalSummaries(user.id, today) : null; // both need them
  // Each section loads on its own. One failing query shows a placeholder for
  // that section only; it must never take the others down with it.
  const [streak, days, progression, habits, challenges, goals, projects, money, tasks, study, workouts, food, schedule, glances, regular, steps, doneTasks, story, macros, muscles, measures, soon, dates, watching] =
    await Promise.all([
      settle("streak", getLoggingStreak(user.id, today)),
      load("timeline", "spine", () => getSpineDays(user.id, today, 30)),
      settle("progression", getProgress(user.id)),
      settle("habits", getTodayHabits(user.id, today)),
      load(["challenges", "opponent"], "challenges", () => getChallengeSummaries(user.id, today)),
      goalsLoad && settle("goals", goalsLoad),
      goalsLoad && load("projects", "projects", () => getProjectSummaries(user.id, goalsLoad)),
      load("money", "money", () => getMoneySnapshot(user.id, today, user.currency)),
      load(["tasks", "opponent"], "tasks", () => getTodayTasks(user.id, today)),
      // A study session is legitimately null when none is active, so a failed
      // load is tracked separately from "no session".
      load("focus", "focus", () => getActiveStudySession(user.id).then((value) => ({ value }))),
      load("glance", "fitness", () => getWorkouts(user.id, { limit: 1 })),
      load("glance", "food", () => getFoodDay(user.id, today)),
      load("schedule", "schedule", () => getTodayScheduleEvents(user.id, user.timezone, today)),
      load("glance", "glances", () => getModuleGlances(user.id, today)),
      load("money", "regular", () => getRegularMoney(user.id, today)),
      settle("guide", getSetupSteps(user.id)),
      load("opponent", "done", () => getRecentlyDone(user.id, user.timezone, today)),
      settle("story", getStory(user.id, today)),
      load("food", "macros", () => Promise.all([getMacroWeek(user.id, today), getTargets(user.id)])),
      load("body", "muscles", () => getMuscleSets(user.id, { since: startOfWeek(today, 1) })),
      load("measures", "measures", async () => {
        const [series, runs] = await Promise.all([listSeries(user.id, today), getMeasureRuns(user.id, today)]);
        const kept = series.filter((m) => !m.archived).slice(0, MEASURES);
        return { kept, runs, goals: await getMeasureGoals(user.id, kept.map((m) => m.id)) };
      }),
      load("coming", "upcoming-events", () => getScheduleEvents(user.id, user.timezone, today, addDays(today, 8), 3)),
      load("coming", "special-days", () => getSpecialDays(user.id, today).then((rows) => rows.filter((r) => r.inDays <= 14).slice(0, 5))),
      load("watching", "media", () => getMediaList(user.id, "in_progress") as Promise<MediaCardRow[]>),
    ]);

  const strikes = [
    ...(tasks ?? []).map(() => 0), ...(doneTasks ?? []).map(() => 1),
    ...(challenges ?? []).filter((c) => c.attempt?.outcome === "in_progress" && c.progress?.currentDayIndex && !c.progress.mustRestart)
      .flatMap((c) => c.rules.map((r) => (c.todayLogs.some((l) => l.ruleId === r.id && l.done) ? 1 : 0))),
  ];

  // A boss takes the place of the day's opponent until it falls.
  const now = story?.now, boss = now?.next.state === "boss" ? now.boss : null, foe = now && boss ? ART[now.id].foes[boss.id] : null;

  const failed = (name: string) => <SectionUnavailable name={name} />;
  const parts: Record<HomePart, React.ReactNode> = {
    opponent: habits && progression ? (
        <SectionBoundary name="Opponent">
          {boss && foe ? (
            <BossCard initial={{ habits, progression }} others={boss.others} fight={boss.fight} name={boss.name} says={boss.says} moves={movesOf(foe)} today={today} userId={user.id}><FoeAlone foe={foe} /></BossCard>
          ) : <DuelCard initial={{ habits, progression }} others={strikes} today={today} userId={user.id} />}
        </SectionBoundary>
      ) : null,
    habits: habits && progression ? <SectionBoundary name="Habits"><HabitsCard initial={{ habits, progression }} today={today} userId={user.id} /></SectionBoundary> : failed("Habits"),
    challenges: challenges ? <SectionBoundary name="Challenges"><TodayChallenges challenges={challenges} today={today} /></SectionBoundary> : failed("Challenges"),
    // An empty list has nothing to say here; the Track page always has the way in.
    tasks: tasks ? (tasks.length ? <SectionBoundary name="Tasks"><TodayTasksCard tasks={tasks} today={today} /></SectionBoundary> : null) : failed("Tasks"),
    schedule: schedule ? (schedule.length ? <SectionBoundary name="Schedule"><ScheduleCard events={schedule} /></SectionBoundary> : null) : failed("Schedule"),
    focus: study ? (study.value ? <SectionBoundary name="Focus"><FocusCard session={study.value} /></SectionBoundary> : null) : failed("Focus"),
    log: <QuickLog today={today} />,
    money: money ? <SectionBoundary name="Money"><MoneyStrip snapshot={money} today={today} regular={regular} /></SectionBoundary> : failed("Money"),
    projects: projects ? <SectionBoundary name="Projects"><TodayProjects projects={projects} today={today} /></SectionBoundary> : failed("Projects"),
    goals: goals ? <SectionBoundary name="Goals"><TodayGoals goals={goals} today={today} /></SectionBoundary> : failed("Goals"),
    glance: (
      <section aria-label="At a glance">
        <CardHeader title="At a glance" />
        <ul className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
          <Glance href="/food/log" icon={MODULES.food} value={food ? (food.totals.totals.kcal ? `${Math.round(food.totals.totals.kcal)} kcal` : "Nothing yet") : null} detail="Eaten today" />
          <Glance href={workouts?.[0] ? `/fitness/${workouts[0].id}` : "/fitness"} icon={MODULES.fitness} value={workouts ? workouts[0]?.name ?? "No workouts" : null} detail={glances?.fitness ?? "Write one down"} />
          {/* Only what you actually use; the rest is a tap away on Track. */}
          {(["study", "tasks", "media", "hobbies", "photos", "meditation", "practice", "ideas"] as const).filter((key) => !glances || glances[key]).slice(0, 6).map((key) => <Glance key={key} href={MODULES[key].href} icon={MODULES[key]} value={glances ? glances[key] : null} detail={MODULES[key].label} />)}
        </ul>
      </section>
    ),
    timeline: days ? <SectionBoundary name="Timeline"><section aria-label="Last 30 days"><DaySpine days={days} today={today} /></section></SectionBoundary> : failed("Timeline"),
    food: macros ? <SectionBoundary name="Food goals"><section aria-label="Food goals"><CardHeader title="Food" action={<See href="/food/log">Track food</See>} /><FoodGoals today={macros[0][macros[0].length - 1]} targets={macros[1]} /></section></SectionBoundary> : failed("Food goals"),
    body: muscles ? <SectionBoundary name="Muscles"><section aria-label="Muscles this week"><CardHeader title="Muscles this week" action={<See href="/fitness/body">Open</See>} /><MusclesWorked title="Most sets" load={muscles} empty="Nothing to colour in yet. Your next workout starts the picture." /></section></SectionBoundary> : failed("Muscles"),
    measures: measures ? (
      <SectionBoundary name="Measures">
        <section aria-label="Measures">
          <CardHeader title="Measures" action={<See href="/metrics">{measures.kept.length ? "See all" : "Add one"}</See>} />
          {measures.kept.length ? <Rows className="-my-2">{measures.kept.map((m) => <MeasureRow key={m.id} measure={m} runs={measures.runs.get(m.id) ?? { all: [] }} goal={measures.goals.get(m.id)} today={today} />)}</Rows> : <p className="text-[0.9375rem] text-text-muted">Nothing measured yet.</p>}
        </section>
      </SectionBoundary>
    ) : failed("Measures"),
    coming: <ComingUp events={soon} days={dates} today={today} />,
    watching: watching ? (
      <SectionBoundary name="Watching and reading">
        <section aria-label="Watching and reading">
          <CardHeader title="Watching and reading" action={<See href="/media">See all</See>} />
          {watching.length ? <MediaGrid items={watching.slice(0, WATCHING)} label="In progress" /> : <p className="text-[0.9375rem] text-text-muted">You&apos;re not in the middle of anything.</p>}
        </section>
      </SectionBoundary>
    ) : failed("Watching and reading"),
  };

  return (
    <div className="panels space-y-4">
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
      <CopyLate />

      {now?.next.state === "ready" ? <StoryLink title={`Chapter ${now.step + 1} is ready`} detail="Your story goes on" />
        : story && !story.story && habits?.length ? <StoryLink title="There is a story here" detail="Three to choose from. What you do each day moves it on." dismiss /> : null}
      {steps ? <SetupCard done={steps.filter((s) => s.done).length} total={steps.length} next={steps.find((s) => !s.done)?.title ?? null} /> : null}

      {on.map((part) => <Fragment key={part}>{parts[part]}</Fragment>)}

      <div className="text-center"><Link href="/settings/home" className={buttonVariants({ variant: "ghost", size: "sm" })}><SlidersHorizontal className="size-4" aria-hidden />Choose what&apos;s on Home</Link></div>
    </div>
  );
}

const See = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="tap shrink-0 text-[0.8125rem] text-accent hover:underline">{children}</Link>;

function Glance({ href, icon: m, value, detail }: { href: string; icon: (typeof MODULES)[keyof typeof MODULES]; value: string | null; detail: string }) {
  return (
    <li className="border-t border-border">
      <Link href={href} className="press flex h-full min-h-14 items-center gap-3 py-2">
        <m.icon className="size-5 shrink-0" style={{ color: `var(--f-${m.family})` }} aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-[0.9375rem] font-medium">{value ?? "Couldn't load"}</span>
          <span className="block truncate text-[0.8125rem] text-text-muted">{detail}</span>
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
