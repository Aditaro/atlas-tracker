import { Predictor } from "@/components/finance/predictor";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getBaselineSaving } from "@/lib/queries/budgets";
import { getMonthView } from "@/lib/queries/finance";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Savings predictor" };

export default async function PredictorPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [view, baseline] = await Promise.all([getMonthView(user.id, today), getBaselineSaving(user.id, today)]);
  return (
    <div>
      <ModuleHeader module="finance" title="Savings predictor" back={{ href: "/finance", label: "Money" }} />
      <Card className="mt-4"><Predictor currentMinor={view.netWorthMinor} baselineMinor={baseline} currency={user.currency} today={today} /></Card>
    </div>
  );
}
