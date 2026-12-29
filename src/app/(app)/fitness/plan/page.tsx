import Link from "next/link";
import { ModuleHeader } from "@/components/module-scaffold";
import { WeekPlan } from "@/components/fitness/week-plan";
import { EmptyState } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { getRoutines, getWeekPlan } from "@/lib/queries/fitness";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Weekly plan" };

export default async function PlanPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);

  const [week, routines] = await Promise.all([
    getWeekPlan(user.id, today),
    getRoutines(user.id),
  ]);

  return (
    <div>
      <ModuleHeader
        module="fitness"
        title="Weekly plan"
        back={{ href: "/fitness", label: "Fitness" }}
      />

      {routines.length === 0 ? (
        <EmptyState
          icon={MODULES.fitness.icon}
          family="body"
          message="Save a routine first, then give it a day here."
          action={<Link href="/fitness/routines/new" className={buttonVariants({ variant: "primary" })}>Add a routine</Link>}
        />
      ) : (
        <WeekPlan initial={week} routines={routines} />
      )}
    </div>
  );
}
