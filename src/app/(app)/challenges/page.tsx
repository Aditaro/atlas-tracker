import Link from "next/link";
import { Flame, Plus } from "lucide-react";
import { ChallengeList } from "@/components/challenges/challenge-list";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getChallengeSummaries } from "@/lib/queries/challenges";
import { listReminders } from "@/lib/queries/reminders";
import { getStored } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Challenges" };

export default async function ChallengesPage({ searchParams }: { searchParams: Promise<{ stored?: string | string[] }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const storedOnly = (await searchParams).stored === "1";
  const [challenges, reminders, stored] = await Promise.all([
    getChallengeSummaries(user.id, today),
    listReminders(user.id),
    getStored(user.id, user.timezone, today, "challenges"),
  ]);
  const storedIds = new Set(stored.map((row) => row.id));
  const visible = challenges.filter((challenge) => storedIds.has(challenge.id) === storedOnly);
  return <div>
    <div className="flex items-start justify-between gap-3"><header className="flex items-center gap-2 pt-2 pb-1"><Flame className="size-5 text-accent" aria-hidden /><h1 className="font-display text-3xl font-bold">Challenges</h1></header><Link href="/challenges/new" className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}><Plus className="size-4" />New</Link></div>
    <p className="mt-1 text-sm text-text-muted">A set number of days and a few rules to keep each day.</p>
    {storedOnly ? <Link href="/challenges" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent hover:underline">Back to challenges</Link> : null}
    <ChallengeList challenges={visible} today={today} reminders={reminders} />
    {!storedOnly && stored.length > 0 ? <Link href="/storage?kind=challenges" className="mt-3 inline-flex min-h-11 items-center text-xs text-text-muted hover:text-text">{stored.length} older {stored.length === 1 ? "one" : "ones"} in storage</Link> : null}
  </div>;
}
