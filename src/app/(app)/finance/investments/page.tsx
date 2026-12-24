import { ArchiveInvestment, AddEntry, DeleteInvestment } from "@/components/finance/bills-ui";
import { InvestmentTotal, MonthBars } from "@/components/finance/month-bars";
import { ModuleHeader } from "@/components/module-scaffold";
import { QuickMoney } from "@/components/today/quick-money";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getAccounts } from "@/lib/queries/finance";
import { getInvestedByMonth, getInvestments, getMoneyChoices } from "@/lib/queries/investments";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Investments" };

export default async function InvestmentsPage() {
  const user = await requireUser(), today = userToday(user.timezone), currency = user.currency;
  const [{ each, total }, months, accounts, choices] = await Promise.all([getInvestments(user.id), getInvestedByMonth(user.id, today, 12), getAccounts(user.id), getMoneyChoices(user.id, today)]);
  const money = (minor: number) => formatMoney(minor, { currency });
  const held = each.filter((i) => !i.archived), old = each.filter((i) => i.archived);
  return (
    <div>
      <ModuleHeader module="finance" title="Investments" back={{ href: "/finance", label: "Money" }} />
      <Card className="mt-4">
        {each.length ? <InvestmentTotal total={total} currency={currency} /> : <EmptyState message="Put money in below and name what it's for. It leaves your bank and starts counting here." />}
        {months.some((m) => m.amountMinor) ? <MonthBars months={months.slice(-6)} currency={currency} /> : null}
        {months.some((m) => m.amountMinor) ? <p className="mt-3 text-xs text-text-muted">{money(months.reduce((s, m) => s + m.amountMinor, 0))} in the last twelve months</p> : null}
      </Card>
      <Card className="mt-3"><QuickMoney accounts={accounts} choices={choices} today={today} currency={currency} only="invested" /></Card>

      {held.map((i) => (
        <Card key={i.id} className="mt-3">
          <CardHeader title={i.name} />
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span data-numeric className="font-display text-xl font-semibold">{money(i.value ?? i.invested)}</span>
            {i.gain !== null ? <span data-numeric className={`text-sm ${i.gain >= 0 ? "text-good" : "text-text-secondary"}`}>{i.gain >= 0 ? "Up" : "Down"} {money(Math.abs(i.gain))}{i.gainPct !== null ? ` (${Math.abs(i.gainPct)}%)` : ""}</span> : null}
          </p>
          <p className="text-xs text-text-muted">{money(i.invested)} put in{i.valueDate ? `, value from ${shortDate(i.valueDate, { relativeTo: today })}` : ", no value recorded yet"}</p>
          <AddEntry investmentId={i.id} name={i.name} today={today} currency={currency} />
        </Card>
      ))}
      {old.length ? (
        <details className="mt-3"><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">Archived ({old.length})</summary>
          <ul className="divide-y divide-border rounded-card bg-surface px-4">{old.map((i) => <li key={i.id} className="flex min-h-14 flex-wrap items-center gap-2 py-1 text-sm"><span className="min-w-0 flex-1 truncate">{i.name}</span><ArchiveInvestment id={i.id} archived /><DeleteInvestment id={i.id} name={i.name} /></li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}
