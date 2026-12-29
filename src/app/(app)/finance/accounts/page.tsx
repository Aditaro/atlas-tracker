import Link from "next/link";
import { Landmark, Plus } from "lucide-react";
import { Money } from "@/components/finance/money-figure";
import { ModuleHeader } from "@/components/module-scaffold";
import { ACCOUNT_ICONS } from "@/components/finance/category-icon";
import { Row, Rows, Tile } from "@/components/ui/rows";
import { formatMoney } from "@/lib/money";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import {
  ACCOUNT_TYPE_LABELS,
  LIABILITY_TYPES,
} from "@/lib/finance/shared";
import { accountBalances, netWorth } from "@/lib/finance/summary";
import { getAccounts, getLedger } from "@/lib/queries/finance";

export const metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const user = await requireUser();

  const [accounts, transactions] = await Promise.all([
    getAccounts(user.id, { includeArchived: true }),
    getLedger(user.id),
  ]);

  const balances = accountBalances(accounts, transactions);
  const open = balances.filter((a) => !a.archived);
  const closed = balances.filter((a) => a.archived);

  const have = open.reduce((sum, a) => sum + Math.max(0, a.balanceMinor), 0), owe = open.reduce((sum, a) => sum + Math.min(0, a.balanceMinor), 0);
  const money = (minor: number) => formatMoney(minor, { currency: user.currency });

  return (
    <div className="panels space-y-4">
      <ModuleHeader
        module="finance"
        title="Accounts"
        back={{ href: "/finance", label: "Money" }}
        actions={open.length ? <Link href="/finance/accounts/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" />New</Link> : null}
      />

      {open.length === 0 ? (
        <EmptyState icon={Landmark} family="money" message="Add the account you spend from, with what's in it today." action={<Link href="/finance/accounts/new" className={buttonVariants({ variant: "primary" })}>Add an account</Link>} />
      ) : (
        <>
          <div><Card className="cut-card">
            <p className="text-[0.9375rem] text-text-secondary">Net worth</p>
            <p data-numeric className="font-display text-[2.75rem] leading-tight font-bold">{money(netWorth(balances))}</p>
            <p className="text-[0.9375rem] text-text-secondary">{owe < 0 ? <>You have {money(have)} and owe {money(-owe)}.</> : "You owe nothing."}</p>
          </Card></div>
          <section>
            <CardHeader title="What's in each" />
            <Rows className="-my-2">
              {open.map((account) => (
                <Row
                  key={account.id}
                  href={`/finance/accounts/${account.id}/edit`}
                  lead={<Tile icon={ACCOUNT_ICONS[account.type]} family="money" />}
                  title={account.name}
                  detail={`${ACCOUNT_TYPE_LABELS[account.type]}, ${account.transactionCount === 0 ? "nothing recorded yet" : `${account.transactionCount} recorded`}`}
                  end={<Money minor={account.balanceMinor} currency={user.currency} tone={LIABILITY_TYPES.has(account.type) ? "debt" : "plain"} />}
                />
              ))}
            </Rows>
          </section>
        </>
      )}

      {closed.length > 0 ? (
        <section>
          <CardHeader title="Closed" />
          <p className="text-[0.8125rem] text-text-muted">A closed account keeps its history and drops out of net worth.</p>
          <Rows>{closed.map((account) => <Row key={account.id} href={`/finance/accounts/${account.id}/edit`} title={account.name} end={money(account.balanceMinor)} />)}</Rows>
        </section>
      ) : null}
    </div>
  );
}
