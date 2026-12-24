import Link from "next/link";
import { Calculator, ChartPie, ChevronLeft, ChevronRight, Gift, Receipt, Upload } from "lucide-react";
import { AddBudget } from "@/components/finance/bills-ui";
import { MoneyPlan } from "@/components/finance/money-plan";
import { InvestmentTotal, MonthBars } from "@/components/finance/month-bars";
import { RegularRow } from "@/components/finance/regular-row";
import { QuickMoney } from "@/components/today/quick-money";
import { Money } from "@/components/finance/money-figure";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import {
  addMonths,
  isSameMonth,
  isValidDateString,
  minDate,
  monthLabel,
  shortDate,
  startOfMonth,
} from "@/lib/dates";
import { groupByDay } from "@/lib/finance/summary";
import { LIABILITY_TYPES } from "@/lib/finance/shared";
import { budgetTone } from "@/lib/finance/budgets";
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
const RECENT_DAYS = 4;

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
    getInvestments(user.id), getInvestedByMonth(user.id, month, 6), getBudgetLines(user.id, month, today), isThisMonth ? getWishMonthly(user.id) : null,
  ]);
  const currency = user.currency;

  const active = view.accounts.filter((a) => !a.archived);
  const days = groupByDay(view.recent);
  const due = regular.filter((r) => r.active && (r.inDays <= (r.kind === "salary" ? 5 : 3) || r.doneOn));
  const investedMinor = invested.at(-1)!.amountMinor, spentMinor = -view.summary.spendMinor, inMinor = view.summary.incomeMinor;
  const leftMinor = inMinor - spentMinor - investedMinor;
  const plan = <MoneyPlan regular={regular} wishMinor={wishMinor} budgets={lines.flatMap((l) => (l.budgetMinor ? [{ id: l.categoryId, name: l.name, amountMinor: l.budgetMinor }] : []))} bankId={active.find((a) => a.type === "checking" || a.type === "savings")?.id ?? null} investments={choices.investments} currency={currency} />;
  const kept = lines.filter((l) => l.budgetMinor && l.status);
  // The bar is your income, or everything that went out when that was more.
  const share = (minor: number) => `${(Math.max(0, minor) / Math.max(inMinor, spentMinor + Math.max(0, investedMinor), 1)) * 100}%`;

  const dayRow = (day: ReturnType<typeof groupByDay<TransactionRow>>[number]) => (
    <div key={day.date}>
      <p className="mb-1 flex items-baseline justify-between text-xs text-text-muted">
        <span>{shortDate(day.date, { relativeTo: today })}</span>
        <Money
          minor={day.netMinor}
          currency={currency}
          tone="plain"
          className="text-xs"
        />
      </p>
      <ul className="divide-y divide-border">
        {day.transactions.map((transaction) => (
          <li key={transaction.id}>
            <Link
              href={`/finance/${transaction.id}`}
              className="-mx-1 flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-surface-2"
            >
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full"
                style={{
                  background: transaction.transferGroupId
                    ? "var(--border-strong)"
                    : (transaction.categoryColor ?? "var(--f-money)"),
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">
                  {transaction.payee ??
                    transaction.note ??
                    (transaction.transferGroupId
                      ? "Transfer"
                      : "No payee")}
                </span>
                <span className="block truncate text-xs text-text-muted">
                  {transaction.accountName}
                  {transaction.categoryName
                    ? ` · ${transaction.categoryName}`
                    : ""}
                  {transaction.tags.map((tag) => ` #${tag}`).join("")}
                </span>
              </span>
              <Money
                minor={transaction.amountMinor}
                currency={currency}
                className="shrink-0 text-sm"
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div>
      <ModuleHeader module="finance" title="Money" />

        <>
          {isThisMonth ? (
            <Card className="mt-4">
              <QuickMoney accounts={active} choices={choices} today={today} currency={currency} />
            </Card>
          ) : null}
          {isThisMonth && due.length ? <div className="mt-3 space-y-1 rounded-card bg-surface px-4 py-2">{due.map((item) => <RegularRow key={`${item.id}:${item.dueOn}`} item={item} today={today} currency={currency} />)}</div> : null}

          <nav
            aria-label="Month"
            className="mt-4 flex items-center justify-between gap-2"
          >
            <Link
              href={`/finance?month=${monthParam(addMonths(view.month, -1))}`}
              aria-label="Previous month"
              className={buttonVariants({ variant: "ghost", size: "icon" })}
            >
              <ChevronLeft className="size-5" />
            </Link>
            <h2 className="font-display text-lg font-bold">
              {monthLabel(view.month, { relativeTo: today })}
            </h2>
            {isThisMonth ? (
              // No forward link out of the current month: a summary of a month
              // that hasn't happened is a screen of zeroes.
              <span className={buttonVariants({ variant: "ghost", size: "icon" })}>
                <ChevronRight className="size-5 opacity-25" />
              </span>
            ) : (
              <Link
                href={`/finance?month=${monthParam(addMonths(view.month, 1))}`}
                aria-label="Next month"
                className={buttonVariants({ variant: "ghost", size: "icon" })}
              >
                <ChevronRight className="size-5" />
              </Link>
            )}
          </nav>

          <Card className="mt-3">
            <p className="text-sm text-text-secondary">{leftMinor < 0 ? "Over what came in" : isThisMonth ? "Left this month" : "Left over"}</p>
            <p className="font-display text-4xl font-bold"><Money minor={Math.abs(leftMinor)} currency={currency} tone="plain" /></p>
            <div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-xs bg-surface-3">
              <span className="grow-in bg-text" style={{ width: share(spentMinor) }} />
              <span className="grow-in bg-accent" style={{ width: share(investedMinor) }} />
            </div>
            <ul className="mt-2 divide-y divide-border text-sm">
              <MonthLine href="/finance/bills" label="Came in" detail="Salary and anything else received" minor={inMinor} currency={currency} />
              <MonthLine href={`/finance/spending?when=${monthParam(view.month)}`} swatch="bg-text" label="Spent" detail={view.onCardMinor > 0 ? <><Money minor={view.onCardMinor} currency={currency} tone="plain" /> of it on your card</> : "Where it went"} minor={spentMinor} currency={currency} />
              <MonthLine href="/finance/investments" swatch="bg-accent" label="Invested" detail="How your investments are doing" minor={investedMinor} currency={currency} />
            </ul>
            {view.change && view.change.deltaMinor !== 0 ? (
              <p className="mt-2 text-xs text-text-muted">
                You spent <Money minor={Math.abs(view.change.deltaMinor)} currency={currency} tone="plain" /> {view.change.deltaMinor > 0 ? "more" : "less"} than {view.comparedTo === "same-point" ? "by this day last month" : "the month before"}.
              </p>
            ) : null}
          </Card>

          {isThisMonth ? plan : null}

          <Card className="mt-3">
            <CardHeader title="Set aside" accent="money" action={kept.length ? <Link href="/finance/budgets" className="-my-3 py-3 text-xs text-accent hover:underline">Change</Link> : null} />
            {kept.length ? (
              <ul className="space-y-3">
                {kept.map((l) => (
                  <li key={l.categoryId}>
                    <p className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-medium">{l.name}</span>
                      <span className="shrink-0 text-xs text-text-muted"><Money minor={Math.abs(l.status!.remainingMinor)} currency={currency} tone="plain" className={l.status!.state === "over" ? "text-critical" : "text-text"} /> {l.status!.state === "over" ? "over" : "left of"} <Money minor={l.budgetMinor!} currency={currency} tone="plain" /></span>
                    </p>
                    {/* Full at the start of the month, and it empties as you spend. */}
                    <span role="progressbar" aria-label={`${l.name}, left to spend`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.max(0, 1 - l.status!.ratio) * 100)} className="mt-1.5 block h-2 overflow-hidden rounded-xs bg-surface-3">
                      <span className={`grow-in block h-full transition-[width] duration-500 ${budgetTone(l.status!.state)}`} style={{ width: `${Math.max(0, 1 - l.status!.ratio) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-text-secondary">Decide what to put aside each month for things like protein or subscriptions, and watch what&apos;s left.</p>}
            {isThisMonth ? <AddBudget currency={currency} /> : null}
          </Card>

          <Card className="mt-3">
            <CardHeader title="Investments" accent="money" action={<Link href="/finance/investments" className="-my-3 py-3 text-xs text-accent hover:underline">Open</Link>} />
            {investing.each.length || investedMinor ? (
              <>
                <InvestmentTotal total={investing.total} currency={currency} />
                <MonthBars months={invested} currency={currency} />
              </>
            ) : <p className="text-sm text-text-secondary">Tap Invested above when you put money in. This shows how much each month, and how it&apos;s doing.</p>}
          </Card>

          <Card className="mt-3">
            <CardHeader
              title="Accounts"
              action={
                <Link
                  href="/finance/accounts"
                  className="text-xs text-text-muted hover:text-text"
                >
                  Manage
                </Link>
              }
            />
            <ul className="divide-y divide-border">
              {active.map((account) => (
                <li
                  key={account.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span className="min-w-0 truncate">{account.name}</span>
                  <Money
                    minor={account.balanceMinor}
                    currency={currency}
                    tone={LIABILITY_TYPES.has(account.type) ? "debt" : "plain"}
                  />
                </li>
              ))}
            </ul>
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-border pt-3 text-sm font-medium">
              <span>Net worth</span>
              <Money minor={view.netWorthMinor} currency={currency} tone="plain" />
            </div>
          </Card>

          <Card className="mt-3">
            <CardHeader
              title={monthLabel(view.month, { relativeTo: today })}
              action={
                view.recent.length >= 40 ? (
                  <span className="text-xs text-text-muted">Latest 40</span>
                ) : null
              }
            />
            {days.length === 0 ? (
              <EmptyState
                message={
                  isThisMonth
                    ? "Nothing recorded this month yet."
                    : "Nothing was recorded that month."
                }
                action={
                  isThisMonth ? (
                    <Link
                      href="/finance/new"
                      className={buttonVariants({ variant: "primary", size: "sm" })}
                    >
                      Record something
                    </Link>
                  ) : null
                }
              />
            ) : (
              <div className="space-y-4">
                {days.slice(0, RECENT_DAYS).map(dayRow)}
                {days.length > RECENT_DAYS ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">Earlier this month</summary><div className="space-y-4">{days.slice(RECENT_DAYS).map(dayRow)}</div></details> : null}
              </div>
            )}
          </Card>

          <nav aria-label="More for money" className="mt-3 grid grid-cols-2 gap-2">
            {([["/finance/spending", ChartPie, "Spending charts"], ["/finance/wishes", Gift, "Wish list"], ["/finance/bills", Receipt, "Salary, bills, SIPs"], ["/finance/import", Upload, "Import"], ["/finance/predictor", Calculator, "Savings target"]] as const).map(([href, Icon, label]) => (
              <Link key={href} href={href} className="press flex min-h-12 items-center gap-2.5 rounded-card bg-surface px-3 text-sm"><Icon className="size-4 shrink-0 text-text-muted" aria-hidden />{label}</Link>
            ))}
          </nav>
        </>
    </div>
  );
}

function MonthLine({ href, swatch, label, detail, minor, currency }: { href: string; swatch?: string; label: string; detail: React.ReactNode; minor: number; currency: string }) {
  return (
    <li>
      <Link href={href} className="press flex min-h-14 items-center gap-3 py-1">
        <span aria-hidden className={`size-2.5 shrink-0 rounded-xs ${swatch ?? "border border-border-strong"}`} />
        <span className="min-w-0 flex-1">{label}<span className="block truncate text-xs text-text-muted">{detail}</span></span>
        <Money minor={minor} currency={currency} tone="plain" className="shrink-0 font-medium" />
        <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
      </Link>
    </li>
  );
}
