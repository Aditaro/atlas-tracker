import { ModuleHeader } from "@/components/module-scaffold";
import { TargetsForm } from "@/components/food/targets-form";
import { requireUser } from "@/lib/auth";
import { getNutritionAverages, getTargets } from "@/lib/queries/nutrition";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Food goals" };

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
        title="Food goals"
        back={{ href: "/food/log", label: "Track food" }}
      />
      <p className="text-sm text-text-secondary">
        Start from what you eat now, then change it a little.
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
