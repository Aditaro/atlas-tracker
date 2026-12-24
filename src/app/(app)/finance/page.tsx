import Link from "next/link";
import { ChartPie, ChevronLeft, ChevronRight, Gift, PiggyBank, Plus, Receipt, TrendingUp, Upload, Wallet } from "lucide-react";
import { CategoryBars } from "@/components/finance/category-bars";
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
import { getMonthView } from "@/lib/queries/finance";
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

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const params = await searchParams;

  const view = await getMonthView(user.id, today, readMonth(params.month, today));
  const currency = user.currency;

  const active = view.accounts.filter((a) => !a.archived);
  const isThisMonth = isSameMonth(view.month, today);
  const days = groupByDay(view.recent);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="finance" title="Money" />
        <Link href="/finance/new" className={`${buttonVariants({ variant: "primary", size: "sm" })} mt-3`}><Plus className="size-4" />New</Link>
      </div>
      <nav aria-label="Money tools" className="mt-3 flex flex-wrap gap-2">
        {([["/finance/spending", ChartPie, "Spending"], ["/finance/wishes", Gift, "Wish list"], ["/finance/bills", Receipt, "Salary, bills & SIPs"], ["/finance/accounts", Wallet, "Accounts"], ["/finance/budgets", PiggyBank, "Budgets"], ["/finance/investments", TrendingUp, "Investments"], ["/finance/import", Upload, "Import"]] as const).map(([href, Icon, label]) => (
          <Link key={href} href={href} className={buttonVariants({ size: "sm" })}><Icon className="size-4" />{label}</Link>
        ))}
      </nav>

      {active.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            message="No accounts yet. Add the one you spend from, with what's in it today — every figure after that is right."
            action={
              <Link
                href="/finance/accounts/new"
                className={buttonVariants({ variant: "primary" })}
              >
                Add an account
              </Link>
            }
          />
        </Card>
      ) : (
        <>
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
            <p className="text-sm text-text-secondary">
              {isThisMonth ? "Spent so far" : "Spent"}
            </p>
            <p className="font-display text-4xl font-bold">
              <Money
                minor={-view.summary.spendMinor}
                currency={currency}
                tone="plain"
              />
            </p>

            {view.change ? (
              <p className="mt-1 text-sm text-text-secondary">
                {view.change.deltaMinor === 0 ? (
                  view.comparedTo === "same-point"
                    ? "Exactly where you were at this point last month."
                    : "Exactly last month's figure."
                ) : (
                  <>
                    <Money
                      minor={Math.abs(view.change.deltaMinor)}
                      currency={currency}
                      tone="plain"
                    />{" "}
                    {view.change.deltaMinor > 0 ? "more" : "less"} than{" "}
                    {view.comparedTo === "same-point"
                      ? "at the same point last month"
                      : "last month"}
                  </>
                )}
              </p>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
              <div>
                <dt className="text-text-muted">Received</dt>
                <dd>
                  <Money minor={view.summary.incomeMinor} currency={currency} />
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Left over</dt>
                <dd>
                  <Money minor={view.summary.netMinor} currency={currency} />
                </dd>
              </div>
            </dl>

            {view.summary.transferredMinor > 0 ? (
              <p className="mt-3 text-xs text-text-muted">
                A further{" "}
                <Money
                  minor={view.summary.transferredMinor}
                  currency={currency}
                  tone="plain"
                />{" "}
                moved between your own accounts or into investments. That is
                neither spending nor income, so it is not counted above.
              </p>
            ) : null}
          </Card>

          {view.byCategory.length > 0 ? (
            <Card className="mt-3">
              <CardHeader title="Where it went" accent="money" action={<Link href={`/finance/spending?when=${monthParam(view.month)}`} className="-my-3 py-3 text-xs text-text-muted hover:text-text">Pie chart and tags</Link>} />
              <CategoryBars totals={view.byCategory} currency={currency} />
            </Card>
          ) : null}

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
                {days.map((day) => (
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
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
