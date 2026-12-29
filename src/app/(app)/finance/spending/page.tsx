import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthPoints } from "@/components/finance/investment-total";
import { moneyIcon } from "@/components/finance/category-icon";
import { SpendBars } from "@/components/finance/spend-bars";
import { TagThese } from "@/components/finance/tag-these";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Bars } from "@/components/ui/charts";
import { chip } from "@/components/ui/chip";
import { Row, Rows, Tile } from "@/components/ui/rows";
import { MODULES } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { addMonths, isSameMonth, monthLabel, shortDate } from "@/lib/dates";
import { groupSpending, monthlySpending, SPEND_BY, spendFinding, spendKeys, spendRange, spendSince, usualMonth, type SpendBy } from "@/lib/finance/spending";
import { formatMoney } from "@/lib/money";
import { getMoneyTags } from "@/lib/queries/finance";
import { getSpending } from "@/lib/queries/spending";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Spending" };
const STRETCHES = { "3m": "3 months", "12m": "12 months", all: "All" } as const;
const SHOWN = 50;

export default async function SpendingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const params = await searchParams;
  const text = (name: string) => { const v = params[name]; return typeof v === "string" ? v : undefined; };
  const { when, from, to } = spendRange(text("when"), today);
  const asked = text("by") ?? "";
  const by: SpendBy = Object.hasOwn(SPEND_BY, asked) ? (asked as SpendBy) : "category";
  const [everything, ideas] = await Promise.all([getSpending(user.id, spendSince({ from, to }), to), getMoneyTags(user.id)]);
  const rows = everything.filter((r) => !from || r.date >= from);
  const { groups, totalMinor, overlaps } = groupSpending(rows, by);
  const picked = groups.find((g) => g.key === text("pick"));
  const matches = (r: (typeof rows)[number]) => !picked || spendKeys(r, by).includes(picked.key);
  const chosen = picked ? rows.filter(matches) : [];
  const months = monthlySpending(everything.filter(matches), to);
  const usual = usualMonth(months);
  const money = (minor: number) => formatMoney(minor, { currency: user.currency });
  const isMonth = from !== null && !(when in STRETCHES);

  const href = (change: { when?: string; by?: string; pick?: string | null }) => {
    const next = new URLSearchParams({ when: change.when ?? when, by: change.by ?? by });
    const pick = change.by ? null : change.pick === undefined ? picked?.key : change.pick;
    if (pick !== null && pick !== undefined) next.set("pick", pick);
    return `/finance/spending?${next}`;
  };

  return (
    <div className="panels space-y-4">
      <ModuleHeader module="finance" title="Spending" back={{ href: "/finance", label: "Money" }} />
      <div className="space-y-3">
        <nav aria-label="When" className="segs">
          <Link href={href({ when: today.slice(0, 7) })} scroll={false} aria-current={isMonth ? "true" : undefined}>Month</Link>
          {Object.entries(STRETCHES).map(([key, label]) => <Link key={key} href={href({ when: key })} scroll={false} aria-current={when === key ? "true" : undefined}>{label}</Link>)}
        </nav>
        <nav aria-label="Group by" className="flex gap-2">
          {Object.entries(SPEND_BY).map(([key, label]) => <Link key={key} href={href({ by: key })} scroll={false} aria-current={by === key ? "true" : undefined} className={chip(by === key)}>{label}</Link>)}
        </nav>
      </div>

      <div><Card className="cut-card">
        <div className="-mt-2 flex min-h-11 items-center">
          <h2 className="min-w-0 flex-1 font-sans text-[0.9375rem] tracking-normal text-text-secondary">Spent {isMonth ? (isSameMonth(from, today) ? "this month" : `in ${monthLabel(from, { relativeTo: today })}`) : when === "all" ? "in all" : `in ${STRETCHES[when as keyof typeof STRETCHES]}`}</h2>
          {isMonth ? <Link href={href({ when: addMonths(from, -1).slice(0, 7) })} scroll={false} aria-label="Previous month" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronLeft className="size-5" /></Link> : null}
          {isMonth && !isSameMonth(from, today) ? <Link href={href({ when: addMonths(from, 1).slice(0, 7) })} scroll={false} aria-label="Next month" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronRight className="size-5" /></Link> : null}
        </div>
        {groups.length === 0 ? (
          <EmptyState icon={MODULES.finance.icon} family="money" message={isMonth ? "Nothing spent in this month." : "Nothing spent yet."} action={<Link href="/finance/new" className={buttonVariants({ variant: "primary" })}>Record something</Link>} />
        ) : (
          <>
            <p data-numeric className="-mt-1 font-display text-[2.75rem] leading-tight font-bold">{money(totalMinor)}</p>
            <p className="mb-3 text-[0.9375rem] text-pretty text-text-secondary">{spendFinding(groups, by, overlaps)}</p>
            <SpendBars key={`${when} ${by}`} groups={groups} currency={user.currency} picked={picked} hrefFor={(pick) => href({ pick })} />
            {overlaps ? <p className="mt-3 text-xs text-text-muted">Something with two tags counts under both, so these can add up to more than you spent.</p> : null}
            {by === "tag" && ideas.length === 0 ? <p className="mt-3 text-sm text-text-secondary">No tags yet. Add them when you record something, or <Link href={href({ by: "shop" })} scroll={false} className="text-accent underline">open a shop</Link> and tag everything from it at once.</p> : null}
          </>
        )}
      </Card></div>

      {picked ? (
        <section className="line-in">
          <CardHeader title={picked.name} action={<span className="text-[0.8125rem] text-text-muted">{picked.count} {picked.count === 1 ? "time" : "times"}</span>} />
          <Rows>
            {chosen.slice(0, SHOWN).map((r) => (
              <Row
                key={r.id}
                href={`/finance/${r.id}`}
                lead={<Tile icon={moneyIcon(r.categoryName, r.payee)} family="money" />}
                title={r.payee ?? "No name"}
                detail={`${shortDate(r.date, { relativeTo: today })}${by !== "category" && r.categoryName ? `, ${r.categoryName}` : ""}${r.tags.map((t) => ` #${t}`).join("")}`}
                end={money(r.amountMinor)}
              />
            ))}
          </Rows>
          {chosen.length > SHOWN ? <p className="pt-2 text-xs text-text-muted">Showing the latest {SHOWN}.</p> : null}
          <TagThese key={picked.key} ids={chosen.map((r) => r.id)} ideas={ideas} />
        </section>
      ) : null}

      {everything.length ? (
        <section>
          <CardHeader title={picked ? `${picked.name}, month by month` : "Month by month"} />
          {usual ? <p className="mb-3 text-[0.9375rem] text-text-secondary">Usually about <strong data-numeric className="text-text">{money(usual)}</strong> a month.</p> : null}
          <Bars key={`${when} ${picked?.key}`} points={monthPoints(months, user.currency)} label="Spent each month" color="var(--f-money)" start="last" />
        </section>
      ) : null}
    </div>
  );
}
