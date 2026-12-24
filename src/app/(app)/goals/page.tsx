import Link from "next/link";
import { Flag, Plus } from "lucide-react";
import { GoalList } from "@/components/goals/goal-list";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getGoalSummaries } from "@/lib/queries/goals";
import { listReminders } from "@/lib/queries/reminders";
import { getStored } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Goals" };

/**
 * A lens, not a module: goals hold no data of their own. Each one derives its
 * progress from whatever it links to, which is why Goals takes the accent
 * rather than a family hue and never appears on the spine.
 */
export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ stored?: string | string[] }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const storedOnly = (await searchParams).stored === "1";
  const [goals, reminders, stored] = await Promise.all([
    getGoalSummaries(user.id, today),
    listReminders(user.id),
    getStored(user.id, user.timezone, today, "goals"),
  ]);
  const storedIds = new Set(stored.map((row) => row.id));
  const visible = goals.filter((goal) => storedIds.has(goal.id) === storedOnly);
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <header className="flex items-center gap-2 pt-2 pb-1">
          <Flag className="size-5 shrink-0 text-accent" aria-hidden />
          <h1 className="font-display text-3xl font-bold">Goals</h1>
        </header>
        <Link href="/goals/new" className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}><Plus className="size-4" />New</Link>
      </div>
      <p className="mt-1 text-sm text-text-muted">Outcomes measured from the records you already keep, or followed with notes.</p>
      <Link href="/goals/review" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Monthly look-back</Link>
      {storedOnly ? <Link href="/goals" className="mt-1 ml-3 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Back to goals</Link> : null}
      <GoalList goals={visible} today={today} reminders={reminders} />
      {!storedOnly && stored.length > 0 ? <Link href="/storage?kind=goals" className="mt-3 inline-flex min-h-11 items-center text-xs text-text-muted hover:text-text">{stored.length} older {stored.length === 1 ? "one" : "ones"} in storage</Link> : null}
    </div>
  );
}
