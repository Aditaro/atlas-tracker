"use client";

import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError as Err, INPUT_CLASS as INPUT, useAct } from "@/components/ui/form";
import { REGULAR, type RegularKind } from "@/lib/finance/bills";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, parseMoneyOrNull } from "@/lib/money";
import { LOCALE } from "@/lib/dates";

type Opt = { id: string; name: string };

const chip = (on: boolean) => `press min-h-11 rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

export function AddBill({ accounts, categories, investments, currency }: { currency: string; accounts: Opt[]; categories: (Opt & { kind: string })[]; investments: Opt[] }) {
  const { act, error, pending } = useAct();
  const [kind, setKind] = useState<RegularKind>("salary");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<"monthly" | "yearly">("monthly");
  const [day, setDay] = useState(1);
  const [month, setMonth] = useState(1);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [investmentId, setInvestmentId] = useState("");
  const [bad, setBad] = useState(false);
  if (accounts.length === 0) return <p className="text-sm text-text-muted">Create an account first.</p>;
  const income = kind === "salary";
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      const minor = parseMoneyOrNull(amount, { decimals: decimalsForCurrency(currency) });
      if (!minor || minor <= 0) return setBad(true);
      setBad(false);
      void act("/api/finance/bills", "POST", { id: newId(), kind, name, amountMinor: minor, cadence, dayOfMonth: day, monthOfYear: cadence === "yearly" ? month : null, accountId, categoryId: categoryId || null, investmentId: kind === "sip" ? investmentId || null : null }, () => { setName(""); setAmount(""); });
    }}>
      <div role="radiogroup" aria-label="What is it?" className="flex flex-wrap gap-2">
        {(Object.keys(REGULAR) as RegularKind[]).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setCategoryId(""); }} className={chip(kind === k)}>{REGULAR[k].label}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm text-text-secondary">Name<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder={REGULAR[kind].hint} /></label>
        <label className="text-sm text-text-secondary">Amount<input className={INPUT} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="0" /></label>
        <label className="text-sm text-text-secondary">Every<select className={INPUT} value={cadence} onChange={(e) => setCadence(e.target.value as typeof cadence)}><option value="monthly">Month</option><option value="yearly">Year</option></select></label>
        <label className="text-sm text-text-secondary">On day<input className={INPUT} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value))} required /></label>
        {cadence === "yearly" ? <label className="text-sm text-text-secondary">Of<select className={INPUT} value={month} onChange={(e) => setMonth(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Date(2024, i, 1).toLocaleDateString(LOCALE, { month: "long" })}</option>)}</select></label> : null}
        <label className="text-sm text-text-secondary">{income ? "Into" : "From"}<select className={INPUT} value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="text-sm text-text-secondary">Category<select className={INPUT} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">None</option>{categories.filter((c) => c.kind === (income ? "income" : "expense")).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        {kind === "sip" && investments.length ? <label className="col-span-2 text-sm text-text-secondary">Adds to investment<select className={INPUT} value={investmentId} onChange={(e) => setInvestmentId(e.target.value)}><option value="">Don&apos;t track it</option>{investments.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label> : null}
      </div>
      {day > 28 ? <p className="text-xs text-text-muted">In shorter months it moves to the last day.</p> : null}
      <Err error={bad ? "Enter an amount" : error} />
      <Button type="submit" variant="primary" disabled={pending}>Add {REGULAR[kind].label.toLowerCase() === "sip" ? "SIP" : REGULAR[kind].label.toLowerCase()}</Button>
    </form>
  );
}

export function BillActions({ id, name, active }: { id: string; name: string; active: boolean }) {
  return (
    <div className="flex flex-wrap gap-1">
      <ActButton url={`/api/finance/bills/${id}`} method="PATCH" body={{ active: !active }}>{active ? "Pause" : "Resume"}</ActButton>
      <ActButton url={`/api/finance/bills/${id}`} method="DELETE" ask="Delete it? Past entries stay." aria-label={`Delete ${name}`}>Delete</ActButton>
    </div>
  );
}

export function AddInvestment() {
  const { act, error } = useAct();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("sip");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act("/api/finance/investments", "POST", { id: newId(), name, kind }, () => setName(""), "You already track one with that name."); }}>
      <label className="min-w-40 flex-1 text-sm">Name<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder="Index fund SIP" /></label>
      <label className="text-sm">Type<select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}>{["sip", "stock", "fund", "deposit", "other"].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
      <Button type="submit" variant="primary">Add</Button>
      <Err error={error} />
    </form>
  );
}

export function AddEntry({ investmentId, today, currency }: { investmentId: string; today: string; currency: string }) {
  const { act, error } = useAct();
  const [kind, setKind] = useState<"contribution" | "valuation">("contribution");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const minor = parseMoneyOrNull(amount, { decimals: decimalsForCurrency(currency) });
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (minor === null) return; void act(`/api/finance/investments/${investmentId}/entries`, "POST", { id: newId(), date, kind, amountMinor: minor }, () => setAmount("")); }}>
      <select aria-label="Entry type" className="h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="contribution">Put in / took out</option><option value="valuation">Worth today</option></select>
      <input aria-label="Amount" inputMode="decimal" placeholder={kind === "contribution" ? "amount (negative = withdrawal)" : "current value"} className="h-9 min-w-32 flex-1 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      <input aria-label="Date" type="date" max={today} className="h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm" value={date} onChange={(e) => setDate(e.target.value)} />
      <Button type="submit" size="sm" variant="primary">Add</Button>
      <Err error={error} />
    </form>
  );
}

export function ArchiveInvestment({ id, archived }: { id: string; archived: boolean }) {
  return <ActButton url={`/api/finance/investments/${id}`} method="PATCH" body={{ archived: !archived }}>{archived ? "Restore" : "Archive"}</ActButton>;
}

export function DeleteInvestment({ id, name }: { id: string; name: string }) {
  return <ActButton url={`/api/finance/investments/${id}`} method="DELETE" ask="Delete it? Money entries stay." aria-label={`Delete ${name}`}>Delete</ActButton>;
}
