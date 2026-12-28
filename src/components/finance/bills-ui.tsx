"use client";

import { useAddBill, useAddBudget, useAddEntry, type EntryKind } from "@/components/finance/use-bills";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError as Err, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { REGULAR, type RegularKind } from "@/lib/finance/bills";
import { LOCALE } from "@/lib/dates";

type Opt = { id: string; name: string };

const chip = (on: boolean) => `press min-h-11 rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

export function AddBill({ accounts, categories, investments, currency }: { currency: string; accounts: Opt[]; categories: (Opt & { kind: string })[]; investments: Opt[] }) {
  const f = useAddBill(accounts[0]?.id ?? "", currency), { kind } = f;
  if (accounts.length === 0) return <p className="text-sm text-text-muted">Create an account first.</p>;
  const income = kind === "salary";
  return (
    <form className="space-y-4" onSubmit={f.onSubmit}>
      <div role="radiogroup" aria-label="What is it?" className="flex flex-wrap gap-2">
        {(Object.keys(REGULAR) as RegularKind[]).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => f.pickKind(k)} className={chip(kind === k)}>{REGULAR[k].label}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm text-text-secondary">Name<input className={INPUT} value={f.name} onChange={(e) => f.setName(e.target.value)} required maxLength={100} placeholder={REGULAR[kind].hint} /></label>
        <label className="text-sm text-text-secondary">Amount<input className={INPUT} inputMode="decimal" value={f.amount} onChange={(e) => f.setAmount(e.target.value)} required placeholder="0" /></label>
        <label className="text-sm text-text-secondary">Every<select className={INPUT} value={f.cadence} onChange={(e) => f.setCadence(e.target.value as typeof f.cadence)}><option value="monthly">Month</option><option value="yearly">Year</option></select></label>
        <label className="text-sm text-text-secondary">On day<input className={INPUT} type="number" inputMode="numeric" min={1} max={31} value={f.day} onChange={(e) => f.setDay(Number(e.target.value))} required /></label>
        {f.cadence === "yearly" ? <label className="text-sm text-text-secondary">Of<select className={INPUT} value={f.month} onChange={(e) => f.setMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Date(2024, i, 1).toLocaleDateString(LOCALE, { month: "long" })}</option>)}</select></label> : null}
        <label className="text-sm text-text-secondary">{income ? "Into" : "From"}<select className={INPUT} value={f.accountId} onChange={(e) => f.setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="text-sm text-text-secondary">Category<select className={INPUT} value={f.categoryId} onChange={(e) => f.setCategoryId(e.target.value)}><option value="">None</option>{categories.filter((c) => c.kind === (income ? "income" : "expense")).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        {kind === "sip" && investments.length ? <label className="col-span-2 text-sm text-text-secondary">Adds to investment<select className={INPUT} value={f.investmentId} onChange={(e) => f.setInvestmentId(e.target.value)}><option value="">A new one with this name</option>{investments.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label> : null}
      </div>
      {f.day > 28 ? <p className="text-xs text-text-muted">In shorter months it moves to the last day.</p> : null}
      <Err error={f.error} />
      <Button type="submit" variant="primary" disabled={f.pending}>{f.pending ? "Adding…" : `Add ${REGULAR[kind].label.toLowerCase() === "sip" ? "SIP" : REGULAR[kind].label.toLowerCase()}`}</Button>
    </form>
  );
}

export function BillActions({ id, name, active }: { id: string; name: string; active: boolean }) {
  return (
    <div className="flex flex-wrap gap-1">
      <ActButton url={`/api/finance/bills/${id}`} method="PATCH" body={{ active: !active }}>{active ? "Pause" : "Resume"}</ActButton>
      <ActButton icon="delete" url={`/api/finance/bills/${id}`} method="DELETE" ask={`Delete “${name}”? Past entries stay.`} aria-label={`Delete ${name}`}>Delete</ActButton>
    </div>
  );
}

const ENTRY: Record<EntryKind, string> = { valuation: "Worth now", in: "Put in earlier", out: "Took out" };

/** One amount against an investment. What it's worth is the everyday one; the others don't touch your accounts. */
export function AddEntry({ investmentId, name, today, currency }: { investmentId: string; name: string; today: string; currency: string }) {
  const { kind, setKind, amount, setAmount, date, setDate, onSubmit, pending, error } = useAddEntry(investmentId, today, currency);
  return (
    <form className="mt-3 space-y-2" onSubmit={onSubmit}>
      <div className="flex gap-2">
        <input aria-label={`${ENTRY[kind]}, ${name}`} inputMode="decimal" placeholder={ENTRY[kind]} value={amount} onChange={(e) => setAmount(e.target.value)} required data-numeric className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-sm" />
        <Button type="submit" size="sm" className="h-11" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
      <Err error={error} />
      <details onInvalidCapture={(e) => { e.currentTarget.open = true; }}>
        <summary className="min-h-11 cursor-pointer py-3 text-xs text-text-muted">More</summary>
        <div role="radiogroup" aria-label="What is it?" className="flex flex-wrap gap-2">
          {(Object.keys(ENTRY) as EntryKind[]).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{ENTRY[k]}</button>)}
        </div>
        <label className="mt-2 block text-xs text-text-secondary">On<input type="date" max={today} required value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} /></label>
        <div className="mt-2 flex flex-wrap gap-1"><ArchiveInvestment id={investmentId} archived={false} /><DeleteInvestment id={investmentId} name={name} /></div>
      </details>
    </form>
  );
}

/** "Protein, 3,000": a name and an amount to set aside each month. */
export function AddBudget({ currency }: { currency: string }) {
  const { name, setName, amount, setAmount, onSubmit, pending, error } = useAddBudget(currency);
  return (
    <form className="mt-3 flex flex-wrap gap-2" onSubmit={onSubmit}>
      <input aria-label="Budget for" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Protein" className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-3 text-sm" />
      <input aria-label="Each month" required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="A month" data-numeric className="h-11 w-28 rounded-lg border border-border bg-surface-2 px-3 text-sm" />
      <Button type="submit" size="sm" className="h-11" disabled={pending}>{pending ? "Saving…" : "Set aside"}</Button>
      <Err error={error} />
    </form>
  );
}

export function ArchiveInvestment({ id, archived }: { id: string; archived: boolean }) {
  return <ActButton url={`/api/finance/investments/${id}`} method="PATCH" body={{ archived: !archived }}>{archived ? "Restore" : "Archive"}</ActButton>;
}

export function DeleteInvestment({ id, name }: { id: string; name: string }) {
  return <ActButton icon="delete" url={`/api/finance/investments/${id}`} method="DELETE" ask={`Delete “${name}”? Its value history goes too; money entries and regular payments stay.`} aria-label={`Delete ${name}`}>Delete</ActButton>;
}
