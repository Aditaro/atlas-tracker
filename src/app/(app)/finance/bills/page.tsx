import { AddBill, BillActions } from "@/components/finance/bills-ui";
import { RegularRow } from "@/components/finance/regular-row";
import { moneyIcon } from "@/components/finance/category-icon";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Tile } from "@/components/ui/rows";
import { Repeat } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { monthlyCost, REGULAR, type RegularKind } from "@/lib/finance/bills";
import { formatMoney } from "@/lib/money";
import { getAccounts, getCategoryChoices } from "@/lib/queries/finance";
import { getInvestmentChoices } from "@/lib/queries/investments";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Regular money" };
const GROUP: Record<RegularKind, string> = { salary: "Coming in", subscription: "Subscriptions", bill: "Bills", sip: "SIPs" };

export default async function RegularMoneyPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [items, accounts, cats, funds] = await Promise.all([
    getRegularMoney(user.id, today),
    getAccounts(user.id),
    getCategoryChoices(user.id),
    getInvestmentChoices(user.id),
  ]);
  const active = items.filter((i) => i.active);
  const inward = monthlyCost(active.filter((i) => i.kind === "salary")), outward = monthlyCost(active.filter((i) => i.kind !== "salary"));
  const money = (n: number) => formatMoney(n, { currency: user.currency });
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="finance" title="Regular money" back={{ href: "/finance", label: "Money" }} />
      {active.length ? (
        <div><Card className="cut-card">
          <p className="text-[0.9375rem] text-text-secondary">{!inward ? "Goes out each month" : inward < outward ? "Short each month" : "Left each month"}</p>
          <p data-numeric className="font-display text-[2.75rem] leading-tight font-bold">{money(inward ? Math.abs(inward - outward) : outward)}</p>
          <p className="text-[0.9375rem] text-text-secondary">{inward ? <>About {money(inward)} comes in and {money(outward)} goes out.</> : "Add your salary to see what that leaves."}</p>
        </Card></div>
      ) : <EmptyState icon={Repeat} family="money" message="Set these up once, then it's one tap when they happen." />}
      {(Object.keys(REGULAR) as RegularKind[]).map((kind) => {
        const mine = items.filter((i) => i.kind === kind);
        return mine.length ? (
          <section key={kind} aria-label={GROUP[kind]}>
            <CardHeader title={GROUP[kind]} />
            <ul className="-my-2 divide-y divide-border">{mine.map((item) => <li key={item.id} className={`flex items-start gap-3 py-2 ${item.active ? "" : "opacity-60"}`}><Tile icon={moneyIcon(item.name, item.kind)} family="money" /><div className="min-w-0 flex-1"><RegularRow key={item.dueOn} item={item} today={today} currency={user.currency} /><div className="-ml-3"><BillActions id={item.id} name={item.name} active={item.active} /></div></div></li>)}</ul>
          </section>
        ) : null;
      })}
      <section><CardHeader title="Add one" /><AddBill accounts={accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }))} categories={cats} investments={funds} currency={user.currency} /></section>
    </div>
  );
}
