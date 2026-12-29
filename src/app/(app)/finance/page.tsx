import Link from "next/link";
import { Calculator, ChartNoAxesColumn, ChevronLeft, ChevronRight, Gift, Receipt, Upload } from "lucide-react";
import { AddBudget } from "@/components/finance/bills-ui";
import { MoneyPlan } from "@/components/finance/money-plan";
import { InvestmentFinding, monthPoints } from "@/components/finance/investment-total";
import { BudgetBar } from "@/components/finance/budget-bar";
import { moneyIcon } from "@/components/finance/category-icon";
import { RegularRow } from "@/components/finance/regular-row";
import { QuickMoney } from "@/components/today/quick-money";
import { Money } from "@/components/finance/money-figure";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Bars, Trend } from "@/components/ui/charts";
import { chip } from "@/components/ui/chip";
import { Row, Rows, Tile } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import {
  addDays,
  addMonths,
  endOfMonth,
  isSameMonth,
  isValidDateString,
  minDate,
  monthLabel,
  shortDate,
  startOfMonth,
} from "@/lib/dates";
import { groupByDay } from "@/lib/finance/summary";
import { LIABILITY_TYPES } from "@/lib/finance/shared";
import { formatMoney } from "@/lib/money";
import { getBudgetLines } from "@/lib/queries/budgets";
import { getMonthView, type TransactionRow } from "@/lib/queries/finance";
import { getInvestedByMonth, getInvestments, getMoneyChoices } from "@/lib/queries/investments";
import { getRegularMoney } from "@/lib/queries/regular-money";
import { getWishMonthly } from "@/lib/queries/wishes";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Money" };

/** `?month=2026-08` — the first of that month, or today's month if absent. */
function readMonth(value: string | string[] | undefined, today: string): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return startOfMonth(today);
  const candidate = /^\d{4}-\d{2}$/.test(raw) ? `${raw}-01` : raw;
  if (!isValidDateString(candidate)) return startOfMonth(today);
  /*
   * Clamped to this month. A future month is a screen of zeroes compared
   * against a month still in progress, and `?month=2027-01` reachable by hand
   * would put the forward chevron back on screen and let you walk out there.
   */
  return minDate(startOfMonth(candidate), startOfMonth(today));
}

const monthParam = (date: string) => date.slice(0, 7);
/** Days of entries shown before the rest fold away. */
const RECENT_DAYS = 3;

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const params = await searchParams;

  const month = readMonth(params.month, today);
  const isThisMonth = isSameMonth(month, today);
  // Looking back shows no plan and no quick entry, so what only they need stays unread.
  const [view, choices, regular, investing, invested, lines, wishMinor] = await Promise.all([
    getMonthView(user.id, today, month), isThisMonth ? getMoneyChoices(user.id, today) : { investments: [], budgets: [], tags: [] }, isThisMonth ? getRegularMoney(user.id, today) : [],
    getInvestments(user.id, today), getInvestedByMonth(user.id, month, 6), getBudgetLines(user.id, month, today), isThisMonth ? getWishMonthly(user.id) : null,
  ]);
  const currency = user.currency;

  const active = view.accounts.filter((a) => !a.archived);
  const days = groupByDay(view.recent);
  const due = regular.filter((r) => r.active && (r.inDays <= (r.kind === "salary" ? 5 : 3) || r.doneOn));
  const investedMinor = invested.at(-1)!.amountMinor, spentMinor = -view.summary.spendMinor, inMinor = view.summary.incomeMinor;
  const leftMinor = inMinor - spentMinor - investedMinor;
  const plan = <MoneyPlan regular={regular} wishMinor={wishMinor} budgets={lines.flatMap((l) => (l.budgetMinor ? [{ id: l.categoryId, name: l.name, amountMinor: l.budgetMinor }] : []))} bankId={active.find((a) => a.type === "checking" || a.type === "savings")?.id ?? null} investments={choices.investments} currency={currency} />;
  const kept = lines.filter((l) => l.budgetMinor && l.status);
  const money = (minor: number) => formatMoney(minor, { currency });
  const thisName = monthLabel(view.month, { relativeTo: today }), lastMonth = addMonths(view.month, -1), lastName = monthLabel(lastMonth, { relativeTo: today });
  const hasBefore = view.runningBefore.at(-1)! > 0;
  const spending = view.running.map((value, i) => ({
    label: shortDate(addDays(view.month, i), { relativeTo: today }), value, shown: money(value),
    note: hasBefore && i < view.runningBefore.length ? `${money(view.runningBefore[i])} by then in ${lastName}` : undefined,
  }));

  const dayRows = (day: ReturnType<typeof groupByDay<TransactionRow>>[number]) => (
    <section key={day.date} aria-label={shortDate(day.date, { relativeTo: today })}>
      <h3 className="flex items-baseline justify-between font-sans tracking-normal text-[0.8125rem] text-text-muted">
        <span className="font-semibold text-text-secondary">{day.date === today ? "Today" : day.date === addDays(today, -1) ? "Yesterday" : shortDate(day.date, { relativeTo: today })}</span>
        {day.netMinor ? <span data-numeric>{money(Math.abs(day.netMinor))} {day.netMinor < 0 ? "out" : "in"}</span> : null}
      </h3>
      <Rows>
        {day.transactions.map((t) => {
          const title = t.payee ?? t.note ?? (t.transferGroupId ? "Transfer" : t.categoryName ?? "No name");
          return (
            <Row
              key={t.id}
              href={`/finance/${t.id}`}
              lead={<Tile icon={t.transferGroupId ? moneyIcon("transfer") : moneyIcon(t.categoryName, title)} family="money" />}
              title={title}
              detail={`${t.categoryName && t.categoryName !== title ? `${t.categoryName}, ` : ""}${t.accountName}${t.tags.map((tag) => ` #${tag}`).join("")}`}
              end={<Money minor={t.amountMinor} currency={currency} signDisplay="always" />}
            />
          );
        })}
      </Rows>
    </section>
  );

  return (
    <div className="panels space-y-4">
      <ModuleHeader module="finance" title="Money" />

      <div><Card className="cut-card">
        <nav aria-label="Month" className="-mt-2 flex items-center">
          <h2 className="min-w-0 flex-1 font-sans text-[0.9375rem] tracking-normal text-text-secondary">{leftMinor < 0 ? "Over what came in" : "Left"} {isThisMonth ? "this month" : `in ${thisName}`}</h2>
          <Link href={`/finance?month=${monthParam(lastMonth)}`} aria-label="Previous month" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronLeft className="size-5" /></Link>
          {/* Nothing forward of this month: one that hasn't happened is a screen of zeroes. */}
          {isThisMonth ? null : <Link href={`/finance?month=${monthParam(addMonths(view.month, 1))}`} aria-label="Next month" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronRight className="size-5" /></Link>}
        </nav>
        <p data-numeric className="-mt-1 font-display text-[2.75rem] leading-tight font-bold">{money(Math.abs(leftMinor))}</p>
        {view.change && view.change.deltaMinor !== 0 ? (
          <p className="text-[0.9375rem] text-text-secondary">Spent <strong data-numeric className="text-text">{money(Math.abs(view.change.deltaMinor))} {view.change.deltaMinor > 0 ? "more" : "less"}</strong> than {view.comparedTo === "same-point" ? "by this day last month" : "the month before"}</p>
        ) : null}
        {spentMinor > 0 || hasBefore ? (
          <div className="mt-4">
            <Trend points={spending} compare={hasBefore ? view.runningBefore : undefined} label="Spent so far, day by day" color="var(--f-money)" className="h-28" />
            {hasBefore ? (
              <p aria-hidden className="mt-1 flex items-center justify-between text-xs text-text-muted">
                <span>1</span>
                <span className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed border-text-muted" />{lastName}</span>
                <span>{Math.max(Number(endOfMonth(view.month).slice(8)), view.runningBefore.length)}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </Card></div>

      {isThisMonth ? <section aria-label="Log money"><QuickMoney accounts={active} choices={choices} today={today} currency={currency} /></section> : null}

      <div>
        <ul aria-label="The month in three" className="grid grid-cols-3 gap-2">
          <Total href="/finance/bills" label="Came in" amount={money(inMinor)} />
          <Total href={`/finance/spending?when=${monthParam(view.month)}`} label="Spent" amount={money(spentMinor)} />
          <Total href="/finance/investments" label="Invested" amount={money(investedMinor)} />
        </ul>
        {view.onCardMinor > 0 ? <p className="mt-1 text-[0.8125rem] text-text-muted"><span data-numeric>{money(view.onCardMinor)}</span> of what you spent went on your card.</p> : null}
      </div>

      {isThisMonth && due.length ? (
        <section>
          <CardHeader title="Coming up" />
          <ul className="-my-2 divide-y divide-border">{due.map((item) => <li key={`${item.id}:${item.dueOn}`} className="flex items-start gap-3 py-2"><Tile icon={moneyIcon(item.name, item.kind)} family="money" /><div className="min-w-0 flex-1"><RegularRow item={item} today={today} currency={currency} /></div></li>)}</ul>
        </section>
      ) : null}

      <section>
        <CardHeader title={isThisMonth ? "What you logged" : `Logged in ${thisName}`} action={view.recent.length >= 40 ? <span className="text-xs text-text-muted">Latest 40</span> : null} />
        {days.length === 0 ? (
          <EmptyState
            icon={MODULES.finance.icon}
            family="money"
            message={isThisMonth ? "Nothing recorded this month yet." : "Nothing was recorded that month."}
            action={isThisMonth ? <Link href="/finance/new" className={buttonVariants()}>Record something</Link> : null}
          />
        ) : (
          <div className="space-y-5">
            {days.slice(0, RECENT_DAYS).map(dayRows)}
            {days.length > RECENT_DAYS ? <details className="-mb-2"><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-secondary">{isThisMonth ? "Earlier this month" : "Earlier that month"}</summary><div className="space-y-5">{days.slice(RECENT_DAYS).map(dayRows)}</div></details> : null}
          </div>
        )}
      </section>

      {isThisMonth ? plan : null}

      <section>
        <CardHeader title="Set aside" action={kept.length ? <Link href="/finance/budgets" className="tap text-sm text-accent hover:underline">Change</Link> : null} />
        {kept.length ? <ul className="space-y-4">{kept.map((l) => <li key={l.categoryId}><BudgetBar line={l} currency={currency} /></li>)}</ul>
          : <p className="text-[0.9375rem] text-text-secondary">Put an amount aside each month, for protein or subscriptions, and watch what&apos;s left.</p>}
        {!isThisMonth ? null : kept.length ? <details className="mt-2 -mb-2"><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-secondary">Set aside for something else</summary><AddBudget currency={currency} /></details> : <AddBudget currency={currency} />}
      </section>

      <section>
        <CardHeader title="Investments" action={<Link href="/finance/investments" className="tap text-sm text-accent hover:underline">Open</Link>} />
        {investing.each.length || investedMinor ? (
          <>
            <p className="mb-3 text-[0.9375rem] text-text-secondary"><strong data-numeric className="text-text">{money(investing.total.value ?? investing.total.invested)}</strong>{investing.total.value === null ? " " : " now. "}<InvestmentFinding total={investing.total} currency={currency} /></p>
            <Bars points={monthPoints(invested, currency)} label="Invested each month" color="var(--f-money)" start="last" className="h-20" />
          </>
        ) : <p className="text-[0.9375rem] text-text-secondary">Pick Invested at the top when you put money in, and see how it&apos;s doing here.</p>}
      </section>

      <section>
        <CardHeader title="Accounts" action={<Link href="/finance/accounts" className="tap text-sm text-accent hover:underline">Manage</Link>} />
        <ul className="text-[0.9375rem]">
          {active.map((account) => (
            <li key={account.id} className="flex min-h-9 items-center justify-between gap-3">
              <span className="min-w-0 truncate">{account.name}</span>
              <Money minor={account.balanceMinor} currency={currency} tone={LIABILITY_TYPES.has(account.type) ? "debt" : "plain"} />
            </li>
          ))}
          <li className="mt-1 flex min-h-11 items-center justify-between gap-3 border-t border-border font-semibold"><span>Net worth</span><Money minor={view.netWorthMinor} currency={currency} tone="plain" /></li>
        </ul>
      </section>

      <nav aria-label="More for money" className="flex flex-wrap gap-2">
        {([["/finance/spending", ChartNoAxesColumn, "Spending charts"], ["/finance/wishes", Gift, "Wish list"], ["/finance/bills", Receipt, "Salary, bills, SIPs"], ["/finance/import", Upload, "Import"], ["/finance/predictor", Calculator, "Savings target"]] as const).map(([href, Icon, label]) => (
          <Link key={href} href={href} className={chip(false)}><Icon className="size-4 shrink-0" aria-hidden />{label}</Link>
        ))}
      </nav>
    </div>
  );
}

function Total({ href, label, amount }: { href: string; label: string; amount: string }) {
  return (
    <li>
      <Link href={href} className="press flex min-h-14 flex-col justify-center rounded-card">
        <span className="flex items-center text-[0.8125rem] text-text-muted">{label}<ChevronRight aria-hidden className="size-3.5" /></span>
        <span data-numeric className="text-[0.9375rem] font-semibold">{amount}</span>
      </Link>
    </li>
  );
}
