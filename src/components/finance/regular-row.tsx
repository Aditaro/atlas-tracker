"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS, useAct } from "@/components/ui/form";
import { shortDate } from "@/lib/dates";
import { EARLY_DAYS, REGULAR } from "@/lib/finance/bills";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull, toDecimalString } from "@/lib/money";
import type { RegularItem } from "@/lib/queries/regular-money";

/** One tap says it happened. Change the amount first if it was different this time; undo if it was a slip. */
export function RegularRow({ item, today, currency, hidden = false }: { item: RegularItem; today: string; currency: string; hidden?: boolean }) {
  const { act, error, pending } = useAct();
  const [editing, setEditing] = useState(false);
  const decimals = decimalsForCurrency(currency);
  const [amount, setAmount] = useState(() => toDecimalString(item.amountMinor, decimals));
  const [bad, setBad] = useState(false);
  const { done, past } = REGULAR[item.kind];
  const url = `/api/finance/bills/${item.id}/pay`;
  const when = item.inDays < 0 ? `was due ${shortDate(item.dueOn, { relativeTo: today })}` : item.inDays === 0 ? "due today" : `${shortDate(item.dueOn, { relativeTo: today })}, in ${item.inDays} day${item.inDays === 1 ? "" : "s"}`;

  // Just marked, or not close yet: a second tap must not record next month too.
  const tooEarly = item.inDays > EARLY_DAYS;

  function mark() {
    const minor = editing ? parseMoneyOrNull(amount, { decimals }) : item.amountMinor;
    if (!minor || minor <= 0) return setBad(true);
    setBad(false);
    void act(url, "POST", { dueOn: item.dueOn, amountMinor: minor }, () => { setEditing(false); navigator.vibrate?.(12); }, "That one is already done.");
  }
  return (
    <div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setEditing(!editing)} aria-expanded={editing} className="min-h-11 min-w-0 flex-1 text-left">
          <span className="block truncate text-sm font-medium">{item.name}</span>
          <span className="block truncate text-xs text-text-muted"><span data-numeric className={item.kind === "salary" ? "text-good" : ""}>{item.kind === "salary" ? "+" : ""}{hidden ? "••••" : formatMoney(item.amountMinor, { currency })}</span> · {when}</span>
        </button>
        {item.doneOn || tooEarly ? null : <Button type="button" size="sm" variant={item.inDays <= 0 ? "primary" : "surface"} disabled={pending || !item.active} onClick={mark}>{done}</Button>}
      </div>
      {editing && !hidden && !item.doneOn && !tooEarly ? <label className="mt-1 block text-xs text-text-secondary">Amount this time<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={INPUT_CLASS} /></label> : null}
      {item.doneOn ? <p className="mt-1 flex items-center gap-2 text-xs text-good">{past}<button type="button" disabled={pending} onClick={() => void act(url, "DELETE", { dueOn: item.doneOn })} className="min-h-11 px-2 text-text-secondary underline">Undo</button></p> : null}
      <FormError error={bad ? "Enter an amount" : error} />
    </div>
  );
}
