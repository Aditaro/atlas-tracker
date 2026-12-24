import Link from "next/link";
import { Flame, Plus } from "lucide-react";
import { ChallengeList } from "@/components/challenges/challenge-list";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { listReminders } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Challenges" };

export default async function ChallengesPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [challenges, reminders] = await Promise.all([getChallengeSummaries(user.id, today), listReminders(user.id)]);
  return <div>
    <div className="flex items-start justify-between gap-3"><header className="flex items-center gap-2 pt-2 pb-1"><Flame className="size-5 text-accent" aria-hidden /><h1 className="font-display text-3xl font-bold">Challenges</h1></header><Link href="/challenges/new" className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}><Plus className="size-4" />New</Link></div>
    <p className="mt-1 text-sm text-text-muted">A set number of days and a few rules to keep each day.</p>
    <ChallengeList challenges={challenges} today={today} reminders={reminders} />
  </div>;
}
