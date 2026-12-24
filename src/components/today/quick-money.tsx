"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { AccountType } from "@/lib/finance/shared";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull } from "@/lib/money";

type Account = { id: string; name: string; type: AccountType };

/** Where it came from, the way you'd say it. Several banks answer to one name; the first is the one used. */
function sources(accounts: Account[]) {
  const of = (...types: AccountType[]) => accounts.filter((a) => types.includes(a.type));
  const bank = of("checking", "savings")[0], cards = of("credit_card"), cash = of("cash")[0];
  const known = [
    ...(bank ? [{ id: bank.id, label: "Bank" }] : []),
    ...cards.map((c) => ({ id: c.id, label: cards.length > 1 ? c.name : "Card" })),
    ...(cash ? [{ id: cash.id, label: "Cash" }] : []),
  ];
  return known.length ? known : accounts.map((a) => ({ id: a.id, label: a.name }));
}
const FIELD = "h-11 min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

/** Amount, what for, done. Anything more detailed is one tap away on the full form. */
export function QuickMoney({ accounts, today, currency }: { accounts: Account[]; today: string; currency: string }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [payee, setPayee] = useState("");
  const from = sources(accounts);
  const [accountId, setAccountId] = useState(from[0]?.id ?? "");
  // Fixed until a save succeeds, so pressing twice or retrying can only ever record one entry.
  const [ids, setIds] = useState(() => ({ entry: newId(), account: newId() }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState("");

  async function save(kind: "expense" | "income") {
    const amountMinor = parseMoneyOrNull(amount, { decimals: decimalsForCurrency(currency) });
    if (!amountMinor || amountMinor <= 0) return setError("Enter an amount first");
    setBusy(true); setError(null); setSaved("");
    let account = accountId;
    if (!account) {
      // First ever entry: money needs an account, so start one rather than send you away to a form.
      const made = await jsonRequest("/api/finance/accounts", "POST", { id: ids.account, name: "Cash", type: "cash", openingBalanceMinor: 0 });
      if (!made.ok) { setBusy(false); return setError(made.body?.error ?? "That didn't save. Try again."); }
      account = ids.account;
      setAccountId(account);
    }
    const res = await jsonRequest("/api/finance/transactions", "POST", { id: ids.entry, kind, date: today, amountMinor, accountId: account, payee: payee.trim() || null });
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "That didn't save. Try again.");
    setSaved(`${kind === "expense" ? "Spent" : "Received"} ${formatMoney(amountMinor, { currency })}${payee.trim() ? ` · ${payee.trim()}` : ""}`);
    setAmount(""); setPayee(""); setIds({ entry: newId(), account: newId() });
    router.refresh();
  }

  return (
    <form className="mt-3 space-y-2 border-t border-border pt-3" onSubmit={(e) => { e.preventDefault(); void save("expense"); }}>
      <div className="flex gap-2">
        <input aria-label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" data-numeric className={`${FIELD} w-28 shrink-0`} />
        <input aria-label="What for" value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="What for?" maxLength={120} className={`${FIELD} flex-1`} />
      </div>
      {from.length > 1 ? (
        <div role="radiogroup" aria-label="From" className="flex flex-wrap gap-2">
          {from.map((f) => <button key={f.id} type="button" role="radio" aria-checked={accountId === f.id} onClick={() => setAccountId(f.id)} className={`press min-h-11 rounded-full border px-4 text-sm ${accountId === f.id ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`}>{f.label}</button>)}
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" size="sm" className="h-11" disabled={busy}>Spent</Button>
        <Button type="button" size="sm" className="h-11" disabled={busy} onClick={() => save("income")}>Received</Button>
        <Link href="/finance/new" className="ml-auto inline-flex min-h-11 shrink-0 items-center text-xs text-accent hover:underline">More options</Link>
      </div>
      <FormError error={error} />
      {saved ? <p role="status" className="text-sm text-good">{saved}</p> : null}
    </form>
  );
}
