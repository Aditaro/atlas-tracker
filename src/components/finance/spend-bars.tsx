import Link from "next/link";
import { Money } from "@/components/finance/money-figure";
import type { SpendGroup } from "@/lib/finance/spending";

const TOP = 6;
const percent = (share: number) => (share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`);

/** Where it went, biggest first. Each bar is a link that opens what's behind it, and only the one you're reading is at full strength. */
export function SpendBars({ groups, currency, picked, hrefFor }: { groups: SpendGroup[]; currency: string; picked?: SpendGroup; hrefFor: (key: string | null) => string }) {
  const rest = groups.slice(TOP), strong = (picked ?? groups[0]).key;
  const row = (g: SpendGroup) => (
    <li key={g.key}>
      <Link href={hrefFor(picked?.key === g.key ? null : g.key)} scroll={false} aria-current={picked?.key === g.key ? "true" : undefined} className="press block min-h-12 py-2">
        <span className="flex items-baseline gap-3 text-[0.9375rem]">
          <span className={`min-w-0 flex-1 truncate ${strong === g.key ? "font-semibold" : ""}`}>{g.name}</span>
          <span data-numeric className="text-[0.8125rem] text-text-muted">{percent(g.share)}</span>
          <Money minor={g.amountMinor} currency={currency} tone="plain" className="min-w-20 text-right font-semibold" />
        </span>
        <span aria-hidden className="mt-1.5 block h-2 rounded-[2px] bg-surface-3">
          <span className="grow-in block h-full rounded-[2px]" style={{ width: `max(3px, ${(g.amountMinor / groups[0].amountMinor) * 100}%)`, background: strong === g.key ? "var(--f-money)" : "color-mix(in srgb, var(--f-money) 38%, var(--surface-3))" }} />
        </span>
      </Link>
    </li>
  );
  return (
    <>
      <ul>{groups.slice(0, TOP).map(row)}</ul>
      {rest.length ? (
        <details open={rest.some((g) => g.key === picked?.key)}>
          <summary className="flex min-h-11 cursor-pointer items-center text-[0.9375rem] text-text-secondary">
            <span className="flex-1">{rest.length} smaller {rest.length === 1 ? "one" : "ones"}</span>
            <Money minor={rest.reduce((sum, g) => sum + g.amountMinor, 0)} currency={currency} tone="plain" className="font-semibold" />
          </summary>
          <ul>{rest.map(row)}</ul>
        </details>
      ) : null}
    </>
  );
}
