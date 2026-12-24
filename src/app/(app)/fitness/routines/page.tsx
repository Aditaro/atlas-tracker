import Link from "next/link";
import { CalendarDays, ChevronRight, Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getRoutines } from "@/lib/queries/fitness";

export const metadata = { title: "Routines" };

const DAY_INITIAL = ["S", "M", "T", "W", "T", "F", "S"];

export default async function RoutinesPage() {
  const user = await requireUser();
  const routines = await getRoutines(user.id);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader
          module="fitness"
          title="Routines"
          back={{ href: "/fitness", label: "Fitness" }}
        />
        <Link
          href="/fitness/routines/new"
          className={buttonVariants({ variant: "primary", size: "sm" }) + " mt-3"}
        >
          <Plus className="size-4" />
          New
        </Link>
      </div>

      <Link
        href="/fitness/plan"
        className="mt-3 flex items-center gap-3 rounded-card border border-border bg-surface p-3 transition-colors hover:bg-surface-2"
      >
        <CalendarDays className="size-5 shrink-0 text-text-muted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Weekly plan</span>
          <span className="block text-xs text-text-muted">
            Which routine runs on which day
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-text-muted" />
      </Link>

      {routines.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            message="No routines yet. A routine is the order you work through, and the numbers you're aiming at — the logger fills the rest in from last time."
            action={
              <Link
                href="/fitness/routines/new"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Build your first routine
              </Link>
            }
          />
        </Card>
      ) : (
        <ul className="mt-4 space-y-2">
          {routines.map((routine) => (
            <li key={routine.id}>
              <Link
                href={`/fitness/routines/${routine.id}/edit`}
                className="flex items-center gap-3 rounded-card border border-border bg-surface p-3 transition-colors hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {routine.name}
                  </span>
                  <span className="block truncate text-xs text-text-muted">
                    {routine.exerciseCount} exercise
                    {routine.exerciseCount === 1 ? "" : "s"}
                    {routine.weekdays.length > 0
                      ? ` · ${routine.weekdays.map((d) => DAY_INITIAL[d]).join(" ")}`
                      : " · not scheduled"}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
