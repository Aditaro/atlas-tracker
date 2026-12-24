"use client";

import { useBudgetEditor } from "@/components/finance/use-budget-editor";
import { Button } from "@/components/ui/button";
import { budgetTone } from "@/lib/finance/budgets";
import { formatMoney, toDecimalString } from "@/lib/money";
import type { BudgetLine } from "@/lib/queries/budgets";

export function BudgetEditor({ lines, currency }: { lines: BudgetLine[]; currency: string }) {
  const { decimals, error, save, remove } = useBudgetEditor(currency);

  if (lines.length === 0) return <p className="py-6 text-center text-sm text-text-muted">Add some expense categories first.</p>;
  return (
    <div>
      {error ? <p role="alert" className="mb-2 text-sm text-critical">{error}</p> : null}
      <ul className="divide-y divide-border">
        {lines.map((l) => (
          <li key={l.categoryId} className="space-y-1.5 py-3">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>{l.name}</span>
              <span className="text-text-secondary">
                {formatMoney(l.spentMinor, { currency })}{l.budgetMinor ? ` of ${formatMoney(l.budgetMinor, { currency })}` : " spent"}
              </span>
            </div>
            {l.status && l.budgetMinor ? (
              <>
                <div className="h-2 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={Math.min(100, Math.max(0, Math.round(l.status.ratio * 100)))} aria-valuemin={0} aria-valuemax={100} aria-label={`${l.name} budget used`}>
                  <div className={`h-full ${budgetTone(l.status.state)}`} style={{ width: `${Math.min(100, l.status.ratio * 100)}%` }} />
                </div>
                <p className="text-xs text-text-muted">
                  {l.status.state === "over" ? `Over by ${formatMoney(-l.status.remainingMinor, { currency })}`
                    : l.status.state === "watch" ? `On pace for ${formatMoney(l.status.projectedMinor, { currency })}, over budget`
                    : `${formatMoney(l.status.remainingMinor, { currency })} left`}
                </p>
              </>
            ) : null}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save(l.categoryId, String(f.get("amount") ?? "")); }}>
              <input key={l.budgetMinor ?? "none"} name="amount" inputMode="decimal" aria-label={`${l.name} monthly budget`} placeholder="Monthly budget" defaultValue={l.budgetMinor ? toDecimalString(l.budgetMinor, decimals) : ""} className="h-9 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm" />
              <Button type="submit" size="sm">{l.budgetMinor ? "Update" : "Set"}</Button>
              {l.budgetId ? <Button type="button" size="sm" variant="ghost" onClick={() => remove(l.budgetId!)}>Remove</Button> : null}
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
