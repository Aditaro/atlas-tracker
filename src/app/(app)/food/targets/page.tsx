import { ModuleHeader } from "@/components/module-scaffold";
import { TargetsForm } from "@/components/food/targets-form";
import { requireUser } from "@/lib/auth";
import { getNutritionAverages, getTargets } from "@/lib/queries/nutrition";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Targets" };

export default async function TargetsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);

  const [targets, recent] = await Promise.all([
    getTargets(user.id),
    getNutritionAverages(user.id, today, 14),
  ]);

  return (
    <div>
      <ModuleHeader
        module="food"
        title="Targets"
        back={{ href: "/food/log", label: "Track food" }}
      />
      <p className="mt-1 text-sm text-text-muted">
        Set these against where you are, not against an ideal.
      </p>
      <TargetsForm
        initial={targets}
        averages={recent.averages}
        incomplete={recent.incomplete}
        daysLogged={recent.daysLogged}
      />
    </div>
  );
}
