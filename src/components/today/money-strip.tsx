"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, CreditCard, Eye, EyeOff } from "lucide-react";
import { MinimumCheck } from "@/components/finance/minimum-check";
import { RegularRow } from "@/components/finance/regular-row";
import { QuickMoney } from "@/components/today/quick-money";
import { CardHeader } from "@/components/ui/card";
import { MODULES } from "@/config/modules";
import { formatMoney } from "@/lib/money";
import type { RegularItem } from "@/lib/queries/regular-money";
import type { MoneySnapshot } from "@/lib/queries/today-extras";
import { LOCALE } from "@/lib/dates";

/** Banks and cash read as one number. Cards are what you owe, so they stay apart. */
const POOLED = new Set(["checking", "savings", "cash"]);

export function MoneyStrip({ snapshot, today, regular }: { snapshot: MoneySnapshot; today: string; regular: RegularItem[] | null }) {
  const [hidden, setHidden] = useState(false); // this screen gets opened on a train
  const money = (minor: number) => (hidden ? "••••" : formatMoney(minor, { currency: snapshot.currency }));
  const pool = snapshot.accounts.filter((a) => POOLED.has(a.type));
  const cards = snapshot.accounts.filter((a) => a.type === "credit_card");
  const total = pool.reduce((sum, a) => sum + a.balanceMinor, 0);
  // What needs a tap now: due or late, a payday or bill close by, or something just marked (so it can be undone).
  const soon = regular?.filter((r) => r.active && (r.inDays <= (r.kind === "salary" ? 5 : 3) || r.doneOn)) ?? [];
  const month = new Date(`${today}T12:00:00Z`).toLocaleDateString(LOCALE, { month: "long", timeZone: "UTC" });

  return (
    <section aria-label="Money">
      <CardHeader
        title="Money"
        icon={MODULES.finance.icon}
        accent="money"
        action={
          <div className="-my-2 -mr-2 flex items-center">
            <Link href="/finance" className="inline-flex min-h-11 items-center px-2 text-[0.8125rem] text-accent hover:underline">Open</Link>
            <button type="button" onClick={() => setHidden((v) => !v)} aria-pressed={hidden} aria-label={hidden ? "Show amounts" : "Hide amounts"} className="grid size-11 place-items-center rounded-lg text-text-muted hover:text-text">
              {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        }
      />
      {pool.length ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-end justify-between gap-3 rounded-lg [&::-webkit-details-marker]:hidden">
            <span>
              <span data-numeric className="block font-display text-4xl leading-tight font-bold">{money(total)}</span>
              <span className="text-[0.8125rem] text-text-muted">{pool.length === 1 ? pool[0].name : `across ${pool.length} accounts`}</span>
            </span>
            {pool.length > 1 ? <ChevronDown className="mb-1 size-5 text-text-muted transition-transform group-open:rotate-180" aria-label="Show each account" /> : null}
          </summary>
          {pool.length > 1 ? <dl className="mt-2 space-y-1.5 border-t border-border pt-2 text-sm">{pool.map((a) => <div key={a.id} className="flex justify-between gap-3"><dt className="truncate text-text-secondary">{a.name}</dt><dd data-numeric>{money(a.balanceMinor)}</dd></div>)}</dl> : null}
        </details>
      ) : null}
      <p className="mt-2 text-[0.8125rem] text-text-muted"><span data-numeric className="text-good">{money(snapshot.monthInMinor)}</span> in and <span data-numeric className="text-text-secondary">{money(snapshot.monthOutMinor)}</span> out this month</p>

      {cards.map((card) => (
        <div key={card.id} className="mt-3 flex min-h-14 items-center gap-3 border-t border-border pt-3">
          <CreditCard className="size-5 shrink-0 text-text-secondary" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.9375rem] font-medium">{card.name}</span>
            <span className="block text-[0.8125rem] text-text-muted">{card.balanceMinor < 0 ? <>You owe <span data-numeric className="font-medium text-text">{money(-card.balanceMinor)}</span></> : card.balanceMinor > 0 ? <>In credit <span data-numeric>{money(card.balanceMinor)}</span></> : "Nothing owed"}</span>
          </span>
          {card.balanceMinor < 0 && pool.length ? <Link href={`/finance/new?pay=${card.id}`} className="inline-flex min-h-11 items-center pl-3 text-sm text-accent">Pay card</Link> : null}
        </div>
      ))}

      {soon.length ? <div className="mt-3 space-y-2 border-t border-border pt-3">{soon.map((item) => <RegularRow key={`${item.id}:${item.dueOn}`} item={item} today={today} currency={snapshot.currency} hidden={hidden} />)}</div> : null}
      {snapshot.minimums.length ? <div className="mt-3 space-y-2 border-t border-border pt-2">{snapshot.minimums.map((m) => <MinimumCheck key={m.id} data={m} currency={snapshot.currency} month={month} hidden={hidden} />)}</div> : null}

      <QuickMoney accounts={snapshot.accounts} choices={snapshot.choices} today={today} currency={snapshot.currency} />
    </section>
  );
}
