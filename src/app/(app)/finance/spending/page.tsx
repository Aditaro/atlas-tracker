import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Money } from "@/components/finance/money-figure";
import { SpendPie } from "@/components/finance/spend-pie";
import { TagThese } from "@/components/finance/tag-these";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { addMonths, isSameMonth, minDate, monthLabel, shortDate, startOfMonth } from "@/lib/dates";
import { groupSpending, monthlySpending, SPEND_BY, spendKeys, spendRange, type SpendBy } from "@/lib/finance/spending";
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
  const [everything, ideas] = await Promise.all([getSpending(user.id, from && minDate(from, addMonths(startOfMonth(to), -5)), to), getMoneyTags(user.id)]);
  const rows = everything.filter((r) => !from || r.date >= from);
  const { groups, totalMinor, overlaps } = groupSpending(rows, by);
  const picked = groups.find((g) => g.key === text("pick"));
  const matches = (r: (typeof rows)[number]) => !picked || spendKeys(r, by).includes(picked.key);
  const chosen = picked ? rows.filter(matches) : [];
  const months = monthlySpending(everything.filter(matches), to);
  const highest = Math.max(1, ...months.map((m) => m.amountMinor));
  const isMonth = from !== null && !(when in STRETCHES);

  const href = (change: { when?: string; by?: string; pick?: string | null }) => {
    const next = new URLSearchParams({ when: change.when ?? when, by: change.by ?? by });
    const pick = change.by ? null : change.pick === undefined ? picked?.key : change.pick;
    if (pick !== null && pick !== undefined) next.set("pick", pick);
    return `/finance/spending?${next}`;
  };
  const chip = (on: boolean) => `press inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

  return (
    <div>
      <ModuleHeader module="finance" title="Spending" back={{ href: "/finance", label: "Money" }} />
      <nav aria-label="When" className="mt-3 flex flex-wrap items-center gap-2">
        {isMonth ? (
          <span className="inline-flex items-center">
            <Link href={href({ when: addMonths(from, -1).slice(0, 7) })} scroll={false} aria-label="Previous month" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronLeft className="size-5" /></Link>
            <span aria-current="true" className={chip(true)}>{monthLabel(from, { relativeTo: today })}</span>
            {isSameMonth(from, today) ? null : <Link href={href({ when: addMonths(from, 1).slice(0, 7) })} scroll={false} aria-label="Next month" className={buttonVariants({ variant: "ghost", size: "icon" })}><ChevronRight className="size-5" /></Link>}
          </span>
        ) : <Link href={href({ when: today.slice(0, 7) })} scroll={false} className={chip(false)}>This month</Link>}
        {Object.entries(STRETCHES).map(([key, label]) => <Link key={key} href={href({ when: key })} scroll={false} aria-current={when === key ? "true" : undefined} className={chip(when === key)}>{label}</Link>)}
      </nav>
      <nav aria-label="Group by" className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-2 p-1">
        {Object.entries(SPEND_BY).map(([key, label]) => <Link key={key} href={href({ by: key })} scroll={false} aria-current={by === key ? "true" : undefined} className={`flex min-h-11 items-center justify-center rounded-md text-sm ${by === key ? "bg-surface font-medium text-text" : "text-text-secondary hover:text-text"}`}>{label}</Link>)}
      </nav>

      <Card className="mt-3">
        {groups.length === 0 ? (
          <EmptyState message={isMonth ? "Nothing spent in this month." : "Nothing spent yet."} action={<Link href="/finance/new" className={buttonVariants({ variant: "primary", size: "sm" })}>Record something</Link>} />
        ) : (
          <>
            <SpendPie key={`${when} ${by}`} groups={groups} totalMinor={totalMinor} currency={user.currency} picked={picked} hrefFor={(pick) => href({ pick })} />
            {overlaps ? <p className="mt-3 text-xs text-text-muted">Something with two tags counts under both, so these can add up to more than you spent.</p> : null}
            {by === "tag" && ideas.length === 0 ? <p className="mt-3 text-sm text-text-secondary">No tags yet. Add them when you record something, or <Link href={href({ by: "shop" })} scroll={false} className="text-accent underline">open a shop</Link> and tag everything from it at once.</p> : null}
          </>
        )}
      </Card>

      {picked ? (
        <Card className="line-in mt-3">
          <CardHeader title={picked.name} action={<span className="text-xs text-text-muted">{picked.count} {picked.count === 1 ? "time" : "times"}</span>} />
          <ul className="divide-y divide-border">
            {chosen.slice(0, SHOWN).map((r) => (
              <li key={r.id}>
                <Link href={`/finance/${r.id}`} className="-mx-1 flex min-h-11 items-center gap-3 rounded-lg px-1 py-2 text-sm hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.payee ?? "No name"}</span>
                    <span className="block truncate text-xs text-text-muted">{shortDate(r.date, { relativeTo: today })}{r.categoryName ? ` · ${r.categoryName}` : ""}{r.tags.map((t) => ` #${t}`).join("")}</span>
                  </span>
                  <Money minor={r.amountMinor} currency={user.currency} tone="plain" className="shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
          {chosen.length > SHOWN ? <p className="pt-2 text-xs text-text-muted">Showing the latest {SHOWN}.</p> : null}
          <TagThese key={picked.key} ids={chosen.map((r) => r.id)} ideas={ideas} />
        </Card>
      ) : null}

      {everything.length ? (
        <Card className="mt-3">
          <CardHeader title={picked ? `${picked.name}, month by month` : "Month by month"} />
          <ul className="space-y-1">
            {months.map((m) => (
              <li key={m.month}>
                <Link href={href({ when: m.month.slice(0, 7) })} scroll={false} className="-mx-1 flex min-h-11 items-center gap-3 rounded-lg px-1 text-sm hover:bg-surface-2">
                  <span className="w-10 shrink-0 text-text-secondary">{monthLabel(m.month).slice(0, 3)}</span>
                  <span className="h-2 flex-1 rounded-full bg-surface-2">{m.amountMinor ? <span className="grow-in block h-2 rounded-full" style={{ width: `${Math.max(2, (m.amountMinor / highest) * 100)}%`, background: "var(--f-money)" }} /> : null}</span>
                  <Money minor={m.amountMinor} currency={user.currency} tone="plain" className="w-24 shrink-0 text-right" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
