import { Money } from "@/components/finance/money-figure";
import type { CategoryTotal } from "@/lib/finance/summary";
import { sumMinor } from "@/lib/money";

/**
 * Where the month went, largest first.
 *
 * Bars rather than a pie: comparing lengths against a shared baseline is
 * something people do accurately, and comparing angles is not. Each bar is
 * measured against the LARGEST category, not the total, so the smaller rows
 * stay legible instead of collapsing into slivers — the share is printed
 * alongside for the part the bar can't say.
 */
export function CategoryBars({
  totals,
  currency,
  limit = 7,
}: {
  totals: CategoryTotal[];
  currency: string;
  limit?: number;
}) {
  if (totals.length === 0) return null;

  const largest = totals[0].amountMinor || 1;
  const shown = totals.slice(0, limit);
  const rest = totals.slice(limit);
  const restTotal = sumMinor(rest.map((t) => t.amountMinor));

  return (
    <ul className="space-y-2.5">
      {shown.map((total) => (
        <li key={total.categoryId ?? "none"}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{total.name}</span>
            <span className="flex shrink-0 items-baseline gap-2">
              <Money minor={total.amountMinor} currency={currency} tone="plain" />
              <span data-numeric className="w-9 text-right text-xs text-text-muted">
                {Math.round(total.share * 100)}%
              </span>
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-surface-2">
            <div
              className="h-1.5 rounded-full"
              style={{
                width: `${Math.max(2, (total.amountMinor / largest) * 100)}%`,
                background: total.color ?? "var(--f-money)",
              }}
            />
          </div>
        </li>
      ))}
      {rest.length > 0 ? (
        <li className="flex items-baseline justify-between gap-3 pt-1 text-sm text-text-muted">
          <span>
            {rest.length} smaller {rest.length === 1 ? "category" : "categories"}
          </span>
          <Money minor={restTotal} currency={currency} tone="plain" />
        </li>
      ) : null}
    </ul>
  );
}
