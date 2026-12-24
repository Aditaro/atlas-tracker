import Link from "next/link";
import { Target } from "lucide-react";
import { DailyGoals, MacroForm } from "@/components/food/daily-goals";
import { DayLog } from "@/components/food/day-log";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { addDays } from "@/lib/dates";
import {
  getFoodDay,
  getFrequentFoods,
  getMacroWeek,
  getTargets,
  getTypedDays,
} from "@/lib/queries/nutrition";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Track food" };

export default async function TrackFoodPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);

  const yesterday = addDays(today, -1);
  const [day, frequent, week, targets, typed] = await Promise.all([
    getFoodDay(user.id, today),
    // The foods you actually reach for. After a fortnight this is most of
    // what you eat, which is what makes a personal list beat a database.
    getFrequentFoods(user.id, today),
    getMacroWeek(user.id, today),
    getTargets(user.id),
    getTypedDays(user.id, yesterday, today),
  ]);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="food" title="Track food" back={{ href: "/food", label: "Food" }} />
        <Link href="/food/targets" className={`${buttonVariants({ size: "sm" })} mt-3`}><Target className="size-4" aria-hidden />Goals</Link>
      </div>

      <div className="mt-3">
        <MacroForm
          today={today}
          yesterday={yesterday}
          initial={{
            [today]: typed.get(today) ?? null,
            [yesterday]: typed.get(yesterday) ?? null,
          }}
        />
      </div>

      <div className="mt-3">
        <DailyGoals week={week} targets={targets} />
      </div>
      <DayLog initial={day} frequent={frequent} date={today} />
    </div>
  );
}
