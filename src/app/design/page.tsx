import { DaySpine } from "@/components/day-spine";
import { segmentLabel, type SpineDay } from "@/lib/spine";
import { HabitRow, type HabitRowData } from "@/components/today/habit-row";
import { InsightCard, type Insight } from "@/components/today/insight-card";
import { XpBar } from "@/components/today/xp-bar";
import { Card, CardHeader } from "@/components/ui/card";
import { FAMILY_ORDER } from "@/config/modules";
import { addDays, todayLocal } from "@/lib/dates";

import { notFound } from "next/navigation";

export const metadata = { title: "Design" };

/**
 * Component gallery. Not linked from the nav, and 404s outside development.
 *
 * It exists so the visual system can be reviewed against fixed, deterministic
 * data rather than whatever happens to be in the database today. It sits
 * outside the (app) group on purpose — no session, no shell, components in
 * isolation — which is also why it must not exist in production.
 */

/** mulberry32 — deterministic, so this page never shifts between screenshots. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fixtureDays(count: number, today: string): SpineDay[] {
  const random = rng(20260811);
  const days: SpineDay[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    // Today is deliberately left empty so the hollow column is visible.
    if (i === 0) {
      days.push({ date, segments: [] });
      continue;
    }

    const segments = FAMILY_ORDER.flatMap((family) => {
      // Families fire at different rates, which is what gives the spine its
      // texture — a uniform random fill reads as noise.
      const rate = {
        body: 0.5,
        mind: 0.3,
        money: 0.6,
        habits: 0.85,
        tasks: 0.4,
        life: 0.06,
      }[family];
      if (random() > rate) return [];
      const count = 1 + Math.floor(random() * (family === "money" ? 5 : 3));
      return [{ family, value: count, label: segmentLabel(family, count) }];
    });

    days.push({ date, segments });
  }

  return days;
}

const HABITS: HabitRowData[] = [
  {
    id: "1",
    name: "Meditate",
    targetValue: 1,
    unit: null,
    value: 0,
    resting: false,
    progress: 1,
    currentStreak: 23,
    longestStreak: 23,
    streakUnit: "day",
  },
  {
    id: "2",
    name: "Read 10 pages",
    targetValue: 10,
    unit: "glasses",
    value: 5,
    resting: false,
    progress: 0,
    currentStreak: 12,
    longestStreak: 15,
    streakUnit: "day",
  },
  {
    id: "3",
    name: "Water",
    targetValue: 8,
    unit: "glasses",
    value: 5,
    resting: false,
    progress: 0.625,
    currentStreak: 4,
    longestStreak: 31,
    streakUnit: "day",
  },
  {
    id: "4",
    name: "Gym",
    targetValue: 1,
    unit: null,
    value: 0,
    resting: false,
    progress: 0,
    currentStreak: 0,
    longestStreak: 9,
    streakUnit: "week",
  },
];

const INSIGHTS: Insight[] = [
  {
    id: "a",
    family: "habits",
    title: "Reading slips on Mondays",
    body: "You've missed it three Mondays running, but hit it every other day this month. Worth moving it earlier on Mondays?",
  },
  {
    id: "b",
    family: "money",
    title: "Eating out is running hot",
    body: "₹8,420 so far this month against a three-month average of ₹5,180 — 63% above, with 11 days still to go.",
  },
];

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const today = todayLocal();
  const days = fixtureDays(30, today);

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <header className="pt-2">
        <h1 className="font-display text-3xl font-bold">Design</h1>
        <p className="mt-1 text-sm text-text-muted">
          Fixed sample data. Not linked from the nav.
        </p>
      </header>

      <section>
        <p className="text-sm text-text-muted">Tuesday, 11 August</p>
        <h2 className="font-display text-3xl font-bold">Today</h2>
        <div className="mt-4">
          <DaySpine days={days} today={today} />
        </div>
      </section>

      <Card>
        <XpBar level={7} xpIntoLevel={340} xpForLevel={800} />
      </Card>

      <Card>
        <CardHeader title="Habits" />
        <div className="-mx-1">
          {HABITS.map((habit) => (
            <HabitRow key={habit.id} data={habit} />
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        {INSIGHTS.map((insight) => (
          <InsightCard key={insight.id} insight={insight} />
        ))}
      </div>
    </div>
  );
}
