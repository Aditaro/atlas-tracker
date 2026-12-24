import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { MODULES, type ModuleKey } from "@/config/modules";
import { addDays } from "@/lib/dates";
import { partOrder } from "@/lib/quick-shared";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { getAccounts } from "@/lib/queries/finance";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getMoneyChoices } from "@/lib/queries/investments";
import { listSeries } from "@/lib/queries/metrics";
import { getTypedDays } from "@/lib/queries/nutrition";
import { getProgress } from "@/lib/queries/progress";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { getTodayHabits, userToday } from "@/lib/queries/today";
import { getTodayTasks } from "@/lib/queries/today-extras";

export type Quick = Awaited<ReturnType<typeof getQuick>>;

/** Whatever is active today and can be filled in on the spot. */
export async function getQuick(user: { id: string; timezone: string; currency: string }) {
  const today = userToday(user.timezone), yesterday = addDays(today, -1);
  const [preferences, habits, progression, challenges, series, typed, tasks, regular, accounts, goals, choices] = await Promise.all([
    db.select({ hidden: userPreferences.quickHidden, order: userPreferences.quickOrder, links: userPreferences.quickLinks }).from(userPreferences).where(eq(userPreferences.userId, user.id)).limit(1),
    getTodayHabits(user.id, today), getProgress(user.id), getChallengeSummaries(user.id, today), listSeries(user.id, today),
    getTypedDays(user.id, yesterday, today), getTodayTasks(user.id, today), getRegularMoney(user.id, today), getAccounts(user.id), getGoalSummaries(user.id, today), getMoneyChoices(user.id, today),
  ]);
  return {
    userId: user.id, today, yesterday, currency: user.currency,
    hidden: preferences[0]?.hidden ?? [],
    order: partOrder(preferences[0]?.order ?? []),
    links: (preferences[0]?.links ?? []).filter((k): k is ModuleKey => k in MODULES),
    habits, progression, tasks,
    challenges: challenges.filter((c) => c.attempt?.outcome === "in_progress" && c.progress?.outcome !== "completed"),
    measures: series.filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name, unit: s.unit, value: s.today })),
    goals: goals.filter((g) => g.byNotes && g.status === "active").map((g) => ({ id: g.id, title: g.title, today: g.notes.find((n) => n.date === today)?.body ?? null })),
    macros: { [today]: typed.get(today) ?? null, [yesterday]: typed.get(yesterday) ?? null },
    regular: regular.filter((r) => r.active && (r.inDays <= 0 || r.doneOn)),
    accounts: accounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
    choices,
  };
}
