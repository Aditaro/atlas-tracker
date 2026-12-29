"use client";

import Link from "next/link";
import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { FormError } from "@/components/ui/form";
import { useAddRegular, useRegularAmount, useWishAmount, type PlanKind as Kind } from "@/components/finance/use-money-plan";
import { monthlyCost, monthlyPlan } from "@/lib/finance/bills";
import { newId } from "@/lib/ids";
import { formatMoney } from "@/lib/money";
import type { RegularItem } from "@/lib/queries/regular-money";

const FIELD = "h-11 min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";
const ROWS = [
  { kind: "salary", label: "Salary", ask: "What comes in each month", name: "Salary" },
  { kind: "sip", label: "Investing", ask: "SIPs and anything regular", name: "Index fund" },
  { kind: "subscription", label: "Subscriptions", ask: "Netflix, gym", name: "Netflix" },
  { kind: "bill", label: "Bills", ask: "Rent, electricity, phone", name: "Rent" },
] as const;

/** The main things, asked once: what comes in, what's already promised, and so what is free to spend. */
export function MoneyPlan({ regular, wishMinor, budgets, bankId, investments, currency }: { regular: RegularItem[]; wishMinor: number | null; budgets: { id: string; name: string; amountMinor: number }[]; bankId: string | null; investments: { id: string; name: string }[]; currency: string }) {
  const money = (minor: number) => formatMoney(minor, { currency });
  const items = (kind: Kind) => regular.filter((r) => r.active && r.kind === kind);
  // One id for the bank it may have to start, whichever row gets there first.
  const [newBank] = useState(newId);
  const plan = monthlyPlan({ salary: monthlyCost(items("salary")), sips: monthlyCost(items("sip")), going: [...items("subscription"), ...items("bill")], wish: wishMinor ?? 0, budgets });
  return (
    <section id="plan" className="scroll-mt-4">
      <CardHeader title="Your monthly plan" />
      <p className="mb-1 text-[0.9375rem] text-text-secondary">{!plan.salary ? "What comes in, what's promised, and so what's free." : plan.free >= 0 ? <>That leaves <strong data-numeric className="text-text">{money(plan.free)}</strong> a month to spend freely.</> : <>That is <strong data-numeric className="text-warn">{money(-plan.free)}</strong> more than comes in.</>}</p>
      <ul className="-mb-2 divide-y divide-border">
        {ROWS.map((row) => {
          const mine = items(row.kind), total = monthlyCost(mine);
          return (
            <Row key={row.kind} label={row.label} detail={mine.length ? null : row.ask} amount={mine.length ? money(total) : null}>
              {mine.map((m) => <Amount key={`${m.id}${m.amountMinor}`} item={m} currency={currency} />)}
              <AddRegular kind={row.kind} hint={row.name} bankId={bankId} newBank={newBank} budgets={budgets} investments={investments} currency={currency} />
            </Row>
          );
        })}
        <Row label="Wish list" detail={wishMinor ? null : "Kept for things you're saving up for"} amount={wishMinor ? money(wishMinor) : null}>
          <WishAmount key={wishMinor} minor={wishMinor} currency={currency} />
          <Link href="/finance/wishes" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">See the list</Link>
        </Row>
        {plan.setAside ? <li className="flex min-h-12 items-center gap-3 text-[0.9375rem]"><span className="min-w-0 flex-1">Set aside <span className="text-[0.8125rem] text-text-muted">in your budgets</span></span><span data-numeric className="mr-[1.35rem] font-semibold">{money(plan.setAside)}</span></li> : null}
      </ul>
    </section>
  );
}

function Row({ label, detail, amount, children }: { label: string; detail: string | null; amount: string | null; children: React.ReactNode }) {
  return (
    <li>
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center text-[0.9375rem]">
          <span className="min-w-0 flex-1">{label}</span>
          {amount ? <span data-numeric className="font-semibold">{amount}</span> : <span className="text-accent">Add</span>}
        </summary>
        <div className="space-y-2 pb-3">{detail ? <p className="text-[0.8125rem] text-text-muted">{detail}</p> : null}{children}</div>
      </details>
    </li>
  );
}

function Amount({ item, currency }: { item: RegularItem; currency: string }) {
  const { text, setText, save, pending, error } = useRegularAmount(item, currency);
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <span className="min-w-0 flex-1 truncate text-sm">{item.name}<span className="block text-xs text-text-muted">{item.cadence === "yearly" ? "Every year" : `Day ${item.rule.dayOfMonth}`}</span></span>
      <input aria-label={`${item.name} amount`} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-numeric className={`${FIELD} w-28`} />
      <Button type="submit" size="sm" className="h-11" aria-label={`Save ${item.name}`} disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      <ActButton icon="delete" url={`/api/finance/bills/${item.id}`} method="DELETE" ask={`Delete “${item.name}”? Past entries stay.`} aria-label={`Delete ${item.name}`}>Delete</ActButton>
      <FormError error={error} />
    </form>
  );
}

function AddRegular({ kind, hint, bankId, newBank, budgets, investments, currency }: { kind: Kind; hint: string; bankId: string | null; newBank: string; budgets: { id: string; name: string }[]; investments: { id: string; name: string }[]; currency: string }) {
  const { name, rename, text, setText, day, setDay, add, pending, error } = useAddRegular({ kind, bankId, newBank, budgets, investments, currency });
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      {kind === "salary" ? null : <label className="w-full text-xs text-text-muted">Name<input required maxLength={100} value={name} onChange={(e) => rename(e.target.value)} placeholder={hint} className={`${FIELD} mt-1 w-full`} /></label>}
      <label className="min-w-0 flex-1 text-xs text-text-muted">How much<input required inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-numeric className={`${FIELD} mt-1 w-full`} /></label>
      <label className="w-20 text-xs text-text-muted">On day<input required type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} className={`${FIELD} mt-1 w-full`} /></label>
      <Button type="submit" size="sm" className="h-11" disabled={pending}>{pending ? "Adding…" : "Add"}</Button>
      <FormError error={error} />
    </form>
  );
}

function WishAmount({ minor, currency }: { minor: number | null; currency: string }) {
  const { text, setText, save, pending, error } = useWishAmount(minor, currency);
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="min-w-0 flex-1 text-xs text-text-muted">Keep aside each month<input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} data-numeric className={`${FIELD} mt-1 w-full`} /></label>
      <Button type="submit" size="sm" className="h-11" aria-label="Save the wish list amount" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      <FormError error={error} />
    </form>
  );
}
