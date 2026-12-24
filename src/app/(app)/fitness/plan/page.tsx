import Link from "next/link";
import { ModuleHeader } from "@/components/module-scaffold";
import { WeekPlan } from "@/components/fitness/week-plan";
import { Card, EmptyState } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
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
        <Card className="mt-4">
          <EmptyState
            message="A plan needs routines to point at. Build one first — then give it a day."
            action={
              <Link
                href="/fitness/routines/new"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Build a routine
              </Link>
            }
          />
        </Card>
      ) : (
        <WeekPlan initial={week} routines={routines} />
      )}
    </div>
  );
}
