import Link from "next/link";
import { Plus } from "lucide-react";
import { Money } from "@/components/finance/money-figure";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import {
  ACCOUNT_TYPE_LABELS,
  LIABILITY_TYPES,
} from "@/lib/finance/shared";
import { accountBalances, netWorth } from "@/lib/finance/summary";
import { getAccounts, getTransactions } from "@/lib/queries/finance";

export const metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const user = await requireUser();

  const [accounts, transactions] = await Promise.all([
    getAccounts(user.id, { includeArchived: true }),
    // Every transaction, because a balance is a position rather than a period.
    getTransactions(user.id, { limit: 100_000 }),
  ]);

  const balances = accountBalances(accounts, transactions);
  const open = balances.filter((a) => !a.archived);
  const closed = balances.filter((a) => a.archived);

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader
          module="finance"
          title="Accounts"
          back={{ href: "/finance", label: "Money" }}
        />
        <Link
          href="/finance/accounts/new"
          className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}
        >
          <Plus className="size-4" />
          New
        </Link>
      </div>

      {open.length === 0 ? (
        <Card className="mt-4">
          <EmptyState
            message="Add the account you spend from, with what's in it today."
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
        <Card className="mt-4">
          <ul className="divide-y divide-border">
            {open.map((account) => (
              <li key={account.id}>
                <Link
                  href={`/finance/accounts/${account.id}/edit`}
                  className="-mx-1 flex items-center justify-between gap-3 rounded-lg px-1 py-3 hover:bg-surface-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{account.name}</span>
                    <span className="block truncate text-xs text-text-muted">
                      {ACCOUNT_TYPE_LABELS[account.type]} ·{" "}
                      {account.transactionCount === 0
                        ? "nothing recorded yet"
                        : `${account.transactionCount} recorded`}
                    </span>
                  </span>
                  <Money
                    minor={account.balanceMinor}
                    currency={user.currency}
                    tone={LIABILITY_TYPES.has(account.type) ? "debt" : "plain"}
                    className="shrink-0 text-sm"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-border pt-3 text-sm font-medium">
            <span>Net worth</span>
            <Money minor={netWorth(balances)} currency={user.currency} tone="plain" />
          </div>
        </Card>
      )}

      {closed.length > 0 ? (
        <Card className="mt-3">
          <CardHeader title="Closed" />
          <ul className="divide-y divide-border">
            {closed.map((account) => (
              <li key={account.id}>
                <Link
                  href={`/finance/accounts/${account.id}/edit`}
                  className="-mx-1 flex items-center justify-between gap-3 rounded-lg px-1 py-2.5 text-sm text-text-secondary hover:bg-surface-2"
                >
                  <span className="min-w-0 truncate">{account.name}</span>
                  <Money
                    minor={account.balanceMinor}
                    currency={user.currency}
                    tone="plain"
                    className="shrink-0"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-text-muted">
            A closed account keeps its history and drops out of net worth.
          </p>
        </Card>
      ) : null}
    </div>
  );
}
