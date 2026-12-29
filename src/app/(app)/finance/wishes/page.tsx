import { Gift } from "lucide-react";
import { AddWish, WishBudget, WishCard } from "@/components/finance/wishes-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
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
    <div className="panels space-y-4">
      <ModuleHeader module="finance" title="Wish list" back={{ href: "/finance", label: "Money" }} />
      {wanted.length === 0 ? <EmptyState icon={Gift} family="money" message="Add something you want below, and see when you can buy it." /> : null}
      <div><Card className={wanted.length ? "cut-card" : "rounded-2xl border border-border-strong"}>
        {wanted.length ? (
          <>
            <p className="text-[0.9375rem] text-text-secondary">{toGo ? "To go for everything" : "Kept for everything here"}</p>
            <p data-numeric className="font-display text-[2.75rem] leading-tight font-bold">{formatMoney(toGo || wanted.reduce((sum, w) => sum + w.savedMinor, 0), { currency: user.currency })}</p>
            <p className="mb-4 text-[0.9375rem] text-text-secondary">{toGo === 0 ? "You have enough for all of it." : last && last !== "now" ? <>Done by the end of <strong className="text-text">{monthLabel(last, { relativeTo: today })}</strong>.</> : "Put an amount aside each month to see when."}</p>
          </>
        ) : null}
        <WishBudget key={monthlyMinor} monthlyMinor={monthlyMinor} usualMinor={Math.round(usualMinor / 100) * 100} currency={user.currency} />
        <p className="mt-2 text-xs text-text-muted">It goes to the first thing on the list, then the next. No money moves between your accounts.</p>
      </Card></div>
      {wanted.map((wish, i) => <WishCard key={wish.id} wish={wish} isFirst={i === 0} accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} categories={spending} currency={user.currency} today={today} />)}
      <section>
        <CardHeader title="Add something you want" />
        <AddWish categories={spending} currency={user.currency} />
      </section>
      {bought.length ? (
        <section>
          <CardHeader title="Bought" />
          <Rows>
            {bought.map((b) => (
              <Row key={b.id} title={b.name} detail={shortDate(b.date, { relativeTo: today })} end={formatMoney(b.paidMinor, { currency: user.currency })}>
                <ActButton url={`/api/finance/wishes/${b.id}/buy`} method="DELETE" ask={`Undo buying “${b.name}”? Its Money entry goes too, and the wish returns to your list.`} aria-label={`Undo buying ${b.name}`}>Undo</ActButton>
              </Row>
            ))}
          </Rows>
        </section>
      ) : null}
    </div>
  );
}
