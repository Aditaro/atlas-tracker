import { ArchiveInvestment, AddEntry, DeleteInvestment } from "@/components/finance/bills-ui";
import { InvestmentShares, InvestmentTotal, monthPoints, shade } from "@/components/finance/investment-total";
import { ModuleHeader } from "@/components/module-scaffold";
import { QuickMoney } from "@/components/today/quick-money";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Bars } from "@/components/ui/charts";
import { requireUser } from "@/lib/auth";
import { Plus, TrendingUp } from "lucide-react";
import { shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getAccounts } from "@/lib/queries/finance";
import { getInvestedByMonth, getInvestments, getMoneyChoices } from "@/lib/queries/investments";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Investments" };

const entryName = (e: { kind: string; amountMinor: number }) => (e.kind === "valuation" ? "Worth" : e.amountMinor < 0 ? "Took out" : "Put in");
/** Enough to put a wrong one right. */
const LATEST = 12;

export default async function InvestmentsPage() {
  const user = await requireUser(), today = userToday(user.timezone), currency = user.currency;
  const [{ each, total, growth }, months, accounts, choices] = await Promise.all([getInvestments(user.id, today), getInvestedByMonth(user.id, today, 12), getAccounts(user.id), getMoneyChoices(user.id, today)]);
  const money = (minor: number) => formatMoney(minor, { currency });
  const worth = (i: (typeof each)[number]) => i.value ?? i.invested;
  const held = each.filter((i) => !i.archived).sort((a, b) => worth(b) - worth(a)), old = each.filter((i) => i.archived);
  const all = held.reduce((sum, i) => sum + Math.max(0, worth(i)), 0), share = (i: (typeof each)[number]) => Math.max(0, worth(i)) / all;
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="finance" title="Investments" back={{ href: "/finance", label: "Money" }} />
      {held.length ? <div><Card className="cut-card"><InvestmentTotal total={total} growth={growth} currency={currency} /></Card></div> : <EmptyState icon={TrendingUp} family="money" message="Put money in below and name what it's for. It leaves your bank and starts counting here." />}
      <details open={held.length === 0} className="panels group">
        <summary className={`${buttonVariants({ variant: "primary" })} w-full cursor-pointer list-none group-open:hidden [&::-webkit-details-marker]:hidden`}><Plus className="size-4" aria-hidden />Put money in</summary>
        <Card><QuickMoney accounts={accounts} choices={choices} today={today} currency={currency} only="invested" /></Card>
      </details>

      {held.length ? (
        <section>
          <CardHeader title="Where it is" />
          {held.length > 1 && all > 0 ? <InvestmentShares parts={held.map((i) => ({ name: i.name, share: share(i) }))} /> : null}
          <ul className="mt-2 -mb-2 divide-y divide-border">
            {held.map((i, n) => (
              <li key={i.id}>
                <details>
                  <summary className="press flex min-h-16 cursor-pointer items-center gap-3 py-2">
                    <span aria-hidden className="h-9 w-2 shrink-0 -skew-x-[12deg]" style={{ background: shade(n) }} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate text-base font-semibold">{i.name}</span><span data-numeric className="shrink-0 text-base font-semibold">{money(worth(i))}</span></span>
                      <span data-numeric className="flex justify-between gap-3 text-[0.8125rem] text-text-muted">
                        <span>{held.length > 1 && all > 0 ? `${Math.round(share(i) * 100)}% of it all` : `${money(i.invested)} put in`}</span>
                        <span className={i.gain !== null && i.gain >= 0 ? "text-good" : ""}>{i.gain === null ? "Say what it's worth" : `${i.gain >= 0 ? "Up" : "Down"} ${money(Math.abs(i.gain))}${i.gainPct !== null ? ` (${Math.abs(i.gainPct)}%)` : ""}`}</span>
                      </span>
                    </span>
                  </summary>
                  <div className="pb-3">
                    <p className="text-[0.8125rem] text-text-muted">{money(i.invested)} put in{i.valueDate ? `, value from ${shortDate(i.valueDate, { relativeTo: today })}` : ", no value recorded yet"}</p>
                    <AddEntry investmentId={i.id} name={i.name} today={today} currency={currency} />
                    {i.typed.length ? (
                      <details>
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">What you recorded</summary>
                        <ul className="divide-y divide-border">
                          {i.typed.slice(0, LATEST).map((e) => {
                            const what = `${entryName(e)} ${money(Math.abs(e.amountMinor))}, ${shortDate(e.date, { relativeTo: today })}`;
                            return <li key={e.id} className="flex min-h-12 items-center gap-3 text-[0.9375rem]"><span data-numeric className="min-w-0 flex-1">{what}</span><ActButton icon="delete" url={`/api/finance/investments/${i.id}/entries/${e.id}`} method="DELETE" ask={`Delete “${what}” from ${i.name}?`} aria-label={`Delete ${what}`}>Delete</ActButton></li>;
                          })}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {months.some((m) => m.amountMinor) ? (
        <section>
          <CardHeader title="Month by month" />
          <p className="mb-3 text-[0.9375rem] text-text-secondary"><strong data-numeric className="text-text">{money(months.reduce((s, m) => s + m.amountMinor, 0))}</strong> put in over the last twelve months.</p>
          <Bars points={monthPoints(months, currency)} label="Invested each month" color="var(--f-money)" start="last" className="h-28" />
        </section>
      ) : null}
      {old.length ? (
        <section><details className="-my-2"><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-secondary">Archived ({old.length})</summary>
          <ul className="divide-y divide-border">{old.map((i) => <li key={i.id} className="flex min-h-14 flex-wrap items-center gap-2 py-1 text-sm"><span className="min-w-0 flex-1 truncate">{i.name}</span><ArchiveInvestment id={i.id} archived /><DeleteInvestment id={i.id} name={i.name} /></li>)}</ul>
        </details></section>
      ) : null}
    </div>
  );
}
