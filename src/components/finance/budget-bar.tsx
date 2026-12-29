import { TriangleAlert } from "lucide-react";
import { Money } from "@/components/finance/money-figure";
import type { BudgetLine } from "@/lib/queries/budgets";

/** One budget: full at the start of the month, and it empties as you spend. Past the end, the bar shows by how much. */
export function BudgetBar({ line, currency }: { line: BudgetLine; currency: string }) {
  if (!line.status || !line.budgetMinor) return null;
  const { ratio, remainingMinor, projectedMinor, state } = line.status, over = state === "over";
  const left = Math.round(Math.max(0, 1 - ratio) * 100);
  return (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[0.9375rem] font-medium">{line.name}</span>
        <span className="shrink-0 text-[0.8125rem] text-text-muted">
          {over ? <TriangleAlert aria-hidden className="mr-1 inline size-3.5 -translate-y-px text-critical" /> : null}
          <Money minor={Math.abs(remainingMinor)} currency={currency} tone="plain" className={`text-[0.9375rem] font-semibold ${over ? "text-critical" : "text-text"}`} /> {over ? "over" : "left of"} <Money minor={line.budgetMinor} currency={currency} tone="plain" />
        </span>
      </span>
      <span role="progressbar" aria-label={`${line.name}, left to spend`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={left} className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-[2px] bg-surface-3">
        {over ? <><span className="bg-critical/40" style={{ width: `${100 / ratio}%` }} /><span className="grow-in min-w-1 flex-1 bg-critical" /></> : <span className="grow-in bg-money" style={{ width: `${left}%` }} />}
      </span>
      {state === "watch" ? <span className="mt-1 block text-[0.8125rem] text-text-muted">On pace for <Money minor={projectedMinor} currency={currency} tone="plain" />, which is over</span> : null}
    </>
  );
}
