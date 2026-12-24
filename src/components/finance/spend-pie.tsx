import Link from "next/link";
import { Money } from "@/components/finance/money-figure";
import { pieSlices, type SpendGroup } from "@/lib/finance/spending";

const COLORS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"];
const REST = "var(--border-strong)";
const percent = (share: number) => (share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`);

/** The six biggest as slices and the rest as one grey slice. The list beside it says the same in words, so colour is never the only clue. */
export function SpendPie({ groups, totalMinor, currency, picked, hrefFor }: { groups: SpendGroup[]; totalMinor: number; currency: string; picked?: SpendGroup; hrefFor: (key: string | null) => string }) {
  const top = groups.slice(0, COLORS.length), rest = groups.slice(COLORS.length);
  const restMinor = rest.reduce((sum, g) => sum + g.amountMinor, 0);
  const slices = pieSlices([...top.map((g) => g.amountMinor), ...(rest.length ? [restMinor] : [])]);
  const centre = picked ?? { name: "Spent", amountMinor: totalMinor };
  const row = (g: SpendGroup, color: string) => (
    <li key={g.key}>
      <Link href={hrefFor(picked?.key === g.key ? null : g.key)} scroll={false} aria-current={picked?.key === g.key ? "true" : undefined} className={`-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm hover:bg-surface-2 ${picked?.key === g.key ? "bg-surface-2 font-medium" : ""}`}>
        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <span className="min-w-0 flex-1 truncate">{g.name}</span>
        <Money minor={g.amountMinor} currency={currency} tone="plain" />
        <span data-numeric className="w-9 text-right text-xs text-text-muted">{percent(g.share)}</span>
      </Link>
    </li>
  );
  return (
    <div>
      <div className="relative mx-auto size-56">
        <svg viewBox="0 0 42 42" className="spin-in size-full -rotate-90" aria-hidden>
          {slices.map(({ start, length }, i) => {
            const group = top[i];
            const slice = <circle cx="21" cy="21" r="15.9155" fill="none" stroke={group ? COLORS[i] : REST} strokeWidth="6.5" strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-start} opacity={picked && picked.key !== group?.key ? 0.3 : 1}><title>{group?.name ?? "Everything else"}</title></circle>;
            return group ? <Link key={group.key} href={hrefFor(picked?.key === group.key ? null : group.key)} scroll={false} tabIndex={-1} aria-label={group.name}>{slice}</Link> : <g key="rest">{slice}</g>;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-12 text-center">
          <span className="line-clamp-2 text-xs text-text-secondary">{centre.name}</span>
          <Money minor={centre.amountMinor} currency={currency} tone="plain" className="font-display text-lg font-bold" />
        </div>
      </div>
      <ul className="mt-4">{top.map((g, i) => row(g, COLORS[i]))}</ul>
      {rest.length ? (
        <details open={rest.some((g) => g.key === picked?.key)}>
          <summary className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: REST }} />
            <span className="flex-1 text-text-secondary">{rest.length} smaller {rest.length === 1 ? "one" : "ones"}</span>
            <Money minor={restMinor} currency={currency} tone="plain" />
            <span className="w-9" />
          </summary>
          <ul>{rest.map((g) => row(g, REST))}</ul>
        </details>
      ) : null}
    </div>
  );
}
