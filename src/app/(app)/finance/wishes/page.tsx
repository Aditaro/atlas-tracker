import { Money } from "@/components/finance/money-figure";
import { AddWish, WishBudget, WishCard } from "@/components/finance/wishes-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { monthLabel, shortDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getBaselineSaving } from "@/lib/queries/budgets";
import { getAccounts, getCategories } from "@/lib/queries/finance";
import { userToday } from "@/lib/queries/today";
import { getWishes } from "@/lib/queries/wishes";

export const metadata = { title: "Wish list" };

export default async function WishesPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [{ monthlyMinor, wanted, bought }, usualMinor, accounts, categories] = await Promise.all([
    getWishes(user.id, today), getBaselineSaving(user.id, today), getAccounts(user.id), getCategories(user.id),
  ]);
  const spending = categories.filter((c) => c.kind === "expense").map((c) => ({ id: c.id, name: c.name }));
  const toGo = wanted.reduce((sum, w) => sum + w.leftMinor, 0);
  const last = wanted.findLast((w) => w.leftMinor > 0)?.buyBy;
  return (
    <div>
      <ModuleHeader module="finance" title="Wish list" back={{ href: "/finance", label: "Money" }} />
      <p className="mt-1 text-sm text-text-secondary">
        {wanted.length === 0 ? "Things you want, and when you can buy them." : toGo === 0 ? "You have enough for everything here." : <><strong className="text-text">{formatMoney(toGo, { currency: user.currency })}</strong> to go for everything{last && last !== "now" ? <>, done by the end of <strong className="text-text">{monthLabel(last, { relativeTo: today })}</strong></> : null}.</>}
      </p>
      <Card className="mt-4">
        <WishBudget key={monthlyMinor} monthlyMinor={monthlyMinor} usualMinor={usualMinor} currency={user.currency} />
        <p className="mt-2 text-xs text-text-muted">It goes to the first thing on the list, then the next. No money moves between your accounts.</p>
      </Card>
      {wanted.length ? (
        <ul className="mt-3 space-y-3">
          {wanted.map((wish, i) => <li key={wish.id}><WishCard wish={wish} isFirst={i === 0} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} categories={spending} currency={user.currency} today={today} /></li>)}
        </ul>
      ) : null}
      <Card className="mt-3">
        <h2 className="mb-3 text-sm font-semibold text-text-secondary">Add something you want</h2>
        <AddWish categories={spending} currency={user.currency} />
      </Card>
      {bought.length ? (
        <Card className="mt-3">
          <h2 className="mb-1 text-sm font-semibold text-text-secondary">Bought</h2>
          <ul className="divide-y divide-border">
            {bought.map((b) => (
              <li key={b.id} className="flex min-h-11 items-center gap-3 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">{b.name}<span className="block text-xs text-text-muted">{shortDate(b.date, { relativeTo: today })}</span></span>
                <Money minor={b.paidMinor} currency={user.currency} tone="plain" />
                <ActButton url={`/api/finance/wishes/${b.id}/buy`} method="DELETE" ask={`Undo buying “${b.name}”? Its Money entry goes too, and the wish returns to your list.`} aria-label={`Undo buying ${b.name}`}>Undo</ActButton>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
