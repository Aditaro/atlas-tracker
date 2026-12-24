"use client";

import Link from "next/link";
import { useQuickMoney, MODES, type Mode, type QuickAccount } from "@/components/today/use-quick-money";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import type { MoneyChoices } from "@/lib/queries/investments";

const FIELD = "h-11 min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

const pill = (on: boolean) => `press min-h-11 rounded-full border px-4 text-sm ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

function Pills({ label, options, value, onPick }: { label: string; options: { id: string; label: string }[]; value: string; onPick: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onPick(o.id)} className={pill(value === o.id)}>{o.label}</button>)}
    </div>
  );
}

/** What happened, how much, done. Anything more detailed is one tap away on the full form. */
export function QuickMoney({ accounts, choices, today, currency, only }: { accounts: QuickAccount[]; choices: MoneyChoices; today: string; currency: string; /** Show one kind and hide the choice. */ only?: Mode }) {
  const {
    mode, pickMode, line, setLine, amount, setAmount, fund, setFund, into, setInto,
    from, chosen, pickAccount, naming, towards, pickBudget,
    allTags, saidTags, toggleTag, readBack,
    save, busy, error, saved,
  } = useQuickMoney({ accounts, choices, today, currency, only });

  return (
    <form className="mt-3 space-y-2 border-t border-border pt-3 first:mt-0 first:border-0 first:pt-0" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {only ? null : <div role="radiogroup" aria-label="What happened" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1">
        {(Object.keys(MODES) as Mode[]).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => pickMode(m)} className={`press min-h-11 rounded-md text-sm ${mode === m ? "bg-surface-3 font-medium text-text" : "text-text-secondary"}`}>{MODES[m]}</button>)}
      </div>}
      {mode === "invested" && choices.investments.length ? <Pills label="Into" options={[...choices.investments.map((i) => ({ id: i.id, label: i.name })), { id: "", label: "New" }]} value={into} onPick={setInto} /> : null}
      {mode === "invested" ? (
        <div className="flex gap-2">
          <input aria-label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" data-numeric className={`${FIELD} ${naming ? "w-28 shrink-0" : "flex-1"}`} />
          {naming ? <input aria-label="Investment name" value={fund} onChange={(e) => setFund(e.target.value)} placeholder="Index fund" maxLength={100} className={`${FIELD} flex-1`} /> : null}
        </div>
      ) : (
        <>
          <input aria-label={mode === "spent" ? "What did you spend on?" : "What came in?"} value={line} onChange={(e) => setLine(e.target.value)} maxLength={200} enterKeyHint="done" placeholder={mode === "spent" ? "Groceries 975" : "Salary 85000"} className={`${FIELD} w-full text-base`} />
          {line.trim() ? (
            <p aria-live="polite" className="text-xs text-text-secondary">
              {readBack}
            </p>
          ) : null}
        </>
      )}
      {from.length > 1 ? <Pills label={mode === "received" ? "Into account" : "From account"} options={from} value={chosen} onPick={pickAccount} /> : null}
      {mode === "spent" && choices.budgets.length ? <><p aria-hidden className="pt-1 text-xs text-text-muted">Counts towards</p><Pills label="Counts towards" options={choices.budgets.map((b) => ({ id: b.id, label: b.name }))} value={towards} onPick={pickBudget} /></> : null}
      {mode === "spent" && choices.tags.length ? <div role="group" aria-label="Tags" className="flex flex-wrap gap-x-4">{choices.tags.map((t) => <button key={t} type="button" aria-pressed={allTags.includes(t)} disabled={saidTags.includes(t)} onClick={() => toggleTag(t)} className={`press min-h-11 text-sm ${allTags.includes(t) ? "font-semibold text-accent" : "text-text-muted"}`}>#{t}</button>)}</div> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" size="sm" className="h-11 px-6" disabled={busy}>Save</Button>
        {only ? null : <Link href="/finance/new" className="ml-auto inline-flex min-h-11 shrink-0 items-center text-xs text-accent hover:underline">More options</Link>}
      </div>
      <FormError error={error} />
      {saved ? <p role="status" className="text-sm text-good">{saved}</p> : null}
    </form>
  );
}
