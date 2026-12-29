import Link from "next/link";
import { BudgetEditor } from "@/components/finance/budget-editor";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { startOfMonth } from "@/lib/dates";
import { getBudgetLines } from "@/lib/queries/budgets";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Budgets" };

export default async function BudgetsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const lines = await getBudgetLines(user.id, startOfMonth(today), today);
  return (
    <div>
      <ModuleHeader module="finance" title="Budgets" back={{ href: "/finance", label: "Money" }} />
      <p className="mt-1 text-sm text-text-muted">A standing monthly limit per category, measured against this month&apos;s spending. Transfers don&apos;t count.</p>
      <Card className="mt-4"><BudgetEditor lines={lines} currency={user.currency} /></Card>
      <Link href="/finance/predictor" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent hover:underline">When will I reach a savings target?</Link>
    </div>
  );
}
