import Link from "next/link";
import { ArrowLeft, Flag } from "lucide-react";
import { GoalForm } from "@/components/goals/goal-form";
import { requireUser } from "@/lib/auth";
import { getGoalSources } from "@/lib/queries/goals";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "New goal" };

export default async function NewGoalPage({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  const user = await requireUser();
  const { by } = await searchParams;
  const [sources, today] = await Promise.all([getGoalSources(user.id), userToday(user.timezone)]);
  return (
    <div>
      <header className="pt-2 pb-1">
        <Link
          href="/goals"
          className="mb-2 inline-flex items-center gap-1 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" />
          Goals
        </Link>
        <div className="flex items-center gap-2">
          <Flag className="size-5 shrink-0 text-accent" aria-hidden />
          <h1 className="font-display text-3xl font-bold">New goal</h1>
        </div>
      </header>
      <GoalForm sources={sources} today={today} notes={by === "notes"} />
    </div>
  );
}
