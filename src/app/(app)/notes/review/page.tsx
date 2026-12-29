import Link from "next/link";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Meter } from "@/components/ui/rows";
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
  const wrote = `${journalCount} journal ${journalCount === 1 ? "entry" : "entries"} this week`;
  return (
    <div className="max-w-xl">
      <ModuleHeader module="notes" title="Weekly review" back={{ href: "/notes", label: "Notes" }} />
      <p className="text-[0.9375rem] text-text-secondary">A five-minute look back. Start with what your week says, then keep one useful lesson.</p>
      <div className="mt-5 space-y-5">
        <div><p className="mb-2 text-[0.9375rem] font-medium">{wrote}</p><Meter filled={journalCount} of={7} label={wrote} className="bg-mind" /></div>
        <div>
          <p className="mb-2 text-[0.9375rem] font-medium">{vitality ? `Habits at ${vitality.score}% vitality` : "No habits to look back on yet"}</p>
          {vitality ? <Meter filled={vitality.score / 10} of={10} label={`Habit vitality ${vitality.score}%`} className="bg-habits" /> : null}
        </div>
      </div>
      <Card className="cut-card mt-7 bg-mind/20 p-5">
        <h2 className="text-xl font-bold">Three questions</h2>
        <ol className="mt-3 list-inside list-decimal space-y-2 text-[0.9375rem]"><li>What went well?</li><li>What created friction?</li><li>What is one plan to keep or change?</li></ol>
        <Link href={`/notes/new?template=weekly&week=${week}`} className={buttonVariants({ variant: "primary", size: "lg" }) + " mt-5 w-full"}>Write this week&apos;s review</Link>
      </Card>
    </div>
  );
}
