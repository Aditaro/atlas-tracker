import { and, asc, eq } from "drizzle-orm";
import { AddBill, BillActions } from "@/components/finance/bills-ui";
import { RegularRow } from "@/components/finance/regular-row";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { categories, investments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { monthlyCost, REGULAR, type RegularKind } from "@/lib/finance/bills";
import { formatMoney } from "@/lib/money";
import { getAccounts } from "@/lib/queries/finance";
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
    db.select({ id: categories.id, name: categories.name, kind: categories.kind }).from(categories).where(and(eq(categories.userId, user.id), eq(categories.archived, false))).orderBy(asc(categories.name)),
    db.select({ id: investments.id, name: investments.name }).from(investments).where(and(eq(investments.userId, user.id), eq(investments.archived, false))).orderBy(asc(investments.name)),
  ]);
  const active = items.filter((i) => i.active);
  const inward = monthlyCost(active.filter((i) => i.kind === "salary")), outward = monthlyCost(active.filter((i) => i.kind !== "salary"));
  const money = (n: number) => formatMoney(n, { currency: user.currency });
  return (
    <div>
      <ModuleHeader module="finance" title="Regular money" back={{ href: "/finance", label: "Money" }} />
      {active.length ? <p className="mt-1 text-sm text-text-secondary">Each month, about {inward ? <><strong className="text-good">{money(inward)}</strong> comes in and </> : null}<strong>{money(outward)}</strong> goes out{inward ? <>, leaving <strong>{money(inward - outward)}</strong></> : null}.</p> : <p className="mt-1 text-sm text-text-secondary">Set these up once, then it&apos;s one tap when they happen.</p>}
      {(Object.keys(REGULAR) as RegularKind[]).map((kind) => {
        const mine = items.filter((i) => i.kind === kind);
        return mine.length ? (
          <section key={kind} className="mt-5" aria-label={GROUP[kind]}>
            <h2 className="mb-2 text-sm font-semibold text-text-secondary">{GROUP[kind]}</h2>
            <Card className="p-0"><ul className="divide-y divide-border">{mine.map((item) => <li key={item.id} className={`px-4 py-3 ${item.active ? "" : "opacity-60"}`}><RegularRow key={item.dueOn} item={item} today={today} currency={user.currency} /><BillActions id={item.id} name={item.name} active={item.active} /></li>)}</ul></Card>
          </section>
        ) : null;
      })}
      <Card className="mt-5"><h2 className="mb-3 text-sm font-semibold text-text-secondary">Add one</h2><AddBill accounts={accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }))} categories={cats} investments={funds} currency={user.currency} /></Card>
    </div>
  );
}
