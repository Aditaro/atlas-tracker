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

  const goals = <DailyGoals key="goals" week={week} targets={targets} />;
  const totals = <section key="totals" aria-label="Food totals" className="bg-surface"><MacroForm today={today} yesterday={yesterday} folded={day.entries.length > 0} initial={{ [today]: typed.get(today) ?? null, [yesterday]: typed.get(yesterday) ?? null }} /></section>;
  // With nothing in for today there is only a form to fill. After that, where you stand comes first.
  const started = Object.values(week[week.length - 1].totals).some((amount) => amount != null);

  return (
    <div className="panels space-y-4">
      <ModuleHeader module="food" title="Track food" back={{ href: "/food", label: "Food" }} actions={<Link href="/food/targets" className={buttonVariants({ size: "sm" })}><Target className="size-4" aria-hidden />Goals</Link>} />
      {started ? [goals, totals] : [totals, goals]}
      <DayLog initial={day} frequent={frequent} date={today} />
    </div>
  );
}
