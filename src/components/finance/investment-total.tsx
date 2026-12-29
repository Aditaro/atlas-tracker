import { Trend, type Point } from "@/components/ui/charts";
import { monthLabel, shortDate, type DateString } from "@/lib/dates";
import type { growth, portfolio } from "@/lib/finance/bills";
import { formatMoney } from "@/lib/money";

type Total = ReturnType<typeof portfolio>;
type Growth = ReturnType<typeof growth>;

/** An amount a month, ready for `Bars`. */
export const monthPoints = (months: readonly { month: DateString; amountMinor: number }[], currency: string): Point[] =>
  months.map((m) => ({ label: monthLabel(m.month), value: m.amountMinor, shown: formatMoney(m.amountMinor, { currency }) }));

/** "Up ₹500 (10%) on ₹5,000 put in", or what is still missing to say so. */
export function InvestmentFinding({ total, currency }: { total: Total; currency: string }) {
  const money = (minor: number) => formatMoney(minor, { currency });
  if (total.gain === null) return <>Put in so far. Say what it&apos;s worth to see how it&apos;s doing.</>;
  return <><span data-numeric className={total.gain >= 0 ? "text-good" : "text-text"}>{total.gain >= 0 ? "Up" : "Down"} {money(Math.abs(total.gain))}{total.gainPct !== null ? ` (${Math.abs(total.gainPct)}%)` : ""}</span> on {money(total.invested)} put in</>;
}

/** What it's all worth, and how it got there: the line is its worth, the dashes what you put in. */
export function InvestmentTotal({ total, growth, currency }: { total: Total; growth: Growth; currency: string }) {
  const money = (minor: number) => formatMoney(minor, { currency }), known = total.value !== null;
  const points = growth.map((g): Point => ({ label: shortDate(g.date), value: g.worth, shown: money(g.worth), note: known ? `${money(g.invested)} put in` : undefined }));
  return (
    <>
      <p className="text-[0.9375rem] text-text-secondary">{known ? "Worth now" : "Put in"}</p>
      <p data-numeric className="font-display text-[2.75rem] leading-tight font-bold">{money(total.value ?? total.invested)}</p>
      <p className="text-[0.9375rem] text-text-secondary"><InvestmentFinding total={total} currency={currency} /></p>
      {points.length > 1 ? (
        <div className="mt-1">
          <Trend quiet points={points} compare={known ? growth.map((g) => g.invested) : undefined} label="What it was worth, month by month" color="var(--f-money)" className="h-36" />
          {known ? <p aria-hidden className="mt-1 flex items-center justify-between text-xs text-text-muted"><span>{monthLabel(growth[0].date)}</span><span className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed border-text-muted" />what you put in</span><span>Today</span></p> : null}
        </div>
      ) : null}
    </>
  );
}

/** A shade for each investment, the biggest at full strength. The strip and the list share them. */
export const shade = (i: number) => `color-mix(in srgb, var(--f-money) ${[100, 62, 40, 26][i] ?? 16}%, var(--surface-3))`;

/** Where the money is, as one strip cut into its parts. */
export function InvestmentShares({ parts }: { parts: readonly { name: string; share: number }[] }) {
  return (
    <div role="img" aria-label={parts.map((p) => `${p.name} ${Math.round(p.share * 100)}%`).join(", ")} className="flex h-9 gap-1 px-1">
      {parts.map((p, i) => <span key={p.name} className="grow-in min-w-1.5 -skew-x-[20deg]" style={{ flexGrow: p.share, flexBasis: 0, background: shade(i) }} />)}
    </div>
  );
}
