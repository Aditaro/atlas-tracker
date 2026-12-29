"use client";

import { BudgetBar } from "@/components/finance/budget-bar";
import { useBudgetEditor } from "@/components/finance/use-budget-editor";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { formatMoney, toDecimalString } from "@/lib/money";
import type { BudgetLine } from "@/lib/queries/budgets";

/** The ones you keep, then the rest. A tap on either opens its amount. */
export function BudgetEditor({ lines, currency }: { lines: BudgetLine[]; currency: string }) {
  const { decimals, error, pending, save } = useBudgetEditor(currency);
  const kept = lines.filter((l) => l.budgetMinor), others = lines.filter((l) => !l.budgetMinor && l.spentMinor).sort((a, b) => b.spentMinor - a.spentMinor), unused = lines.filter((l) => !l.budgetMinor && !l.spentMinor);
  const most = others[0]?.spentMinor ?? 0;
  const row = (l: BudgetLine) => (
    <li key={l.categoryId}>
      <details>
        <summary className="flex min-h-14 cursor-pointer items-center py-3">
          <span className="min-w-0 flex-1">
            {l.budgetMinor ? <BudgetBar line={l} currency={currency} /> : (
              <>
                <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate text-[0.9375rem]">{l.name}</span>{l.spentMinor ? <span data-numeric className="shrink-0 text-[0.9375rem] font-semibold">{formatMoney(l.spentMinor, { currency })}</span> : null}</span>
                {l.spentMinor > 0 ? <span aria-hidden className="mt-1.5 block h-1.5 -skew-x-[20deg] bg-money/60" style={{ width: `${Math.max(2, (l.spentMinor / most) * 100)}%` }} /> : null}
              </>
            )}
          </span>
        </summary>
        <form className="flex items-center gap-2 pb-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save(l.categoryId, String(f.get("amount") ?? "")); }}>
          <input key={l.budgetMinor ?? "none"} name="amount" inputMode="decimal" aria-label={`${l.name} monthly budget`} placeholder="Monthly budget" defaultValue={l.budgetMinor ? toDecimalString(l.budgetMinor, decimals) : ""} data-numeric className={`${INPUT_CLASS} mt-0`} />
          <Button type="submit" className="shrink-0" disabled={pending !== null}>{pending === l.categoryId ? "Saving…" : l.budgetMinor ? "Update" : "Set"}</Button>
          {l.budgetId ? <ActButton icon="delete" url={`/api/finance/budgets/${l.budgetId}`} method="DELETE" ask={`Delete “${l.name} budget”? Your entries stay.`} aria-label={`Delete ${l.name} budget`}>Delete</ActButton> : null}
        </form>
      </details>
    </li>
  );
  return (
    <>
      <FormError error={error} />
      {kept.length ? <section><CardHeader title="What you set aside" /><ul className="-my-2 divide-y divide-border">{kept.map(row)}</ul></section> : null}
      {others.length ? <section><CardHeader title="Spent with no budget" /><ul className="-my-2 divide-y divide-border">{others.map(row)}</ul></section> : null}
      {unused.length ? <section><details open={!kept.length && !others.length} className="-my-2"><summary className="flex min-h-14 cursor-pointer items-center text-[0.9375rem] text-text-secondary">{unused.length} more with nothing spent</summary><ul className="divide-y divide-border">{unused.map(row)}</ul></details></section> : null}
    </>
  );
}
