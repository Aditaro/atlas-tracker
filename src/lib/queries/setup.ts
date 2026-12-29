import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";

export type SetupStep = { key: string; title: string; why: string; href: string; done: boolean };

/** Ticked by what is really there, so the guide is right after an import or a restore too. */
export async function getSetupSteps(userId: string): Promise<SetupStep[]> {
  const [r] = await db.execute<Record<string, boolean>>(sql`select
    exists(select 1 from habits where user_id = ${userId}) as habits,
    exists(select 1 from user_preferences where user_id = ${userId} and cardinality(home_parts) > 0) as home,
    exists(select 1 from accounts where user_id = ${userId} and type <> 'cash') as accounts,
    exists(select 1 from recurring_bills where user_id = ${userId}) as regular,
    exists(select 1 from workouts where user_id = ${userId}) as workouts,
    exists(select 1 from goals where user_id = ${userId}) or exists(select 1 from challenges where user_id = ${userId}) as aims,
    exists(select 1 from media_items where user_id = ${userId}) as media,
    exists(select 1 from special_days where user_id = ${userId}) as special,
    exists(select 1 from reminders where user_id = ${userId}) as reminders`);
  return [
    { key: "habits", title: "Add your first habit", why: "One tap a day on Home. Start with one or two.", href: "/habits/new" },
    { key: "home", title: "Choose your Home sections", why: "Keep what you'll use, add more, and put them in your order.", href: "/settings/home" },
    { key: "accounts", title: "Add your bank and card", why: "Banks and cash show as one total; a card stays separate.", href: "/finance/accounts/new" },
    { key: "regular", title: "Add salary, subscriptions and SIPs", why: "Then mark each one with a tap when it happens.", href: "/finance#plan" },
    { key: "workouts", title: "Log a workout, or bring in Hevy", why: "Write it as a note, or import your history from a file.", href: "/fitness" },
    { key: "aims", title: "Set a goal or start a challenge", why: "Both show up on Home and in the calendar.", href: "/goals" },
    { key: "media", title: "Add what you're watching or reading", why: "Keep your place, your score and what to watch next.", href: "/media" },
    { key: "special", title: "Add birthdays", why: "So none of them surprise you.", href: "/calendar/special" },
    { key: "reminders", title: "Turn on reminders", why: "They arrive even when Atlas is closed.", href: "/settings/reminders" },
  ].map((s) => ({ ...s, done: Boolean(r[s.key]) }));
}
