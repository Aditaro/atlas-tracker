import Link from "next/link";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { addDays, startOfWeek } from "@/lib/dates";
import { getHabits } from "@/lib/queries/habits";
import { getJournalCount } from "@/lib/queries/notes";
import { userToday } from "@/lib/queries/today";
import { habitVitality } from "@/lib/vitality";

export const metadata = { title: "Weekly review" };

export default async function WeeklyReviewPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const week = startOfWeek(today);
  const [habits, journalCount] = await Promise.all([getHabits(user.id, today, { historyDays: 8 }), getJournalCount(user.id, week, addDays(week, 6))]);
  const vitality = habitVitality(habits.filter((habit) => !habit.archived).map((habit) => habit.recent), today);
  return <div><ModuleHeader module="notes" title="Weekly review" back={{ href: "/notes", label: "Notes" }} /><Card className="mt-4"><p className="text-sm text-text-secondary">A five-minute look back. Start with what your own data says, then keep one useful lesson.</p><dl className="mt-4 grid grid-cols-2 gap-3"><div><dt className="text-xs text-text-muted">Journal entries</dt><dd data-numeric className="mt-1 font-display text-2xl font-bold">{journalCount}</dd></div><div><dt className="text-xs text-text-muted">Habit vitality</dt><dd data-numeric className="mt-1 font-display text-2xl font-bold text-habits">{vitality ? `${vitality.score}%` : "—"}</dd></div></dl></Card><Card className="mt-4"><h2 className="text-sm font-semibold">Three questions</h2><ol className="mt-3 space-y-2 text-sm text-text-secondary"><li>1. What went well?</li><li>2. What created friction?</li><li>3. What is one plan to keep or change?</li></ol><Link href={`/notes/new?template=weekly&week=${week}`} className={buttonVariants({ variant: "primary", size: "md" }) + " mt-4"}>Write this week&apos;s review</Link></Card></div>;
}
