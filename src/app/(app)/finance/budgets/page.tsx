import Link from "next/link";
import { BudgetEditor } from "@/components/finance/budget-editor";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { startOfMonth } from "@/lib/dates";
import { budgetFinding } from "@/lib/finance/budgets";
import { formatMoney } from "@/lib/money";
import { getBudgetLines } from "@/lib/queries/budgets";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Budgets" };

export default async function BudgetsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const lines = await getBudgetLines(user.id, startOfMonth(today), today);
  const kept = lines.flatMap((l) => (l.budgetMinor && l.status ? [{ name: l.name, budgetMinor: l.budgetMinor, ...l.status }] : []));
  const left = kept.reduce((sum, l) => sum + l.remainingMinor, 0), all = kept.reduce((sum, l) => sum + l.budgetMinor, 0);
  const money = (minor: number) => formatMoney(minor, { currency: user.currency });
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="finance" title="Budgets" back={{ href: "/finance", label: "Money" }} />
      {kept.length ? (
        <div><Card className="cut-card">
          <p className="text-[0.9375rem] text-text-secondary">{left < 0 ? "Over your budgets this month" : "Left in your budgets this month"}</p>
          <p data-numeric className="font-display text-[2.75rem] leading-tight font-bold">{money(Math.abs(left))}</p>
          <p className="text-[0.9375rem] text-pretty text-text-secondary">{budgetFinding(kept)} You set aside {money(all)} a month.</p>
        </Card></div>
      ) : <EmptyState icon={MODULES.finance.icon} family="money" message={lines.length ? "Pick something below and say how much it gets each month. You'll see what's left as you spend." : "Record something under a category first, and you can give it a budget here."} action={lines.length ? null : <Link href="/finance/new" className={buttonVariants({ variant: "primary" })}>Record something</Link>} />}
      <BudgetEditor lines={lines} currency={user.currency} />
      <Link href="/finance/predictor" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">When will I reach a savings target?</Link>
    </div>
  );
}
