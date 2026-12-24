import { decimalsForCurrency, formatMoney } from "@/lib/money";
import { LOCALE, MONTH_NAMES, parseDateString, type DateString } from "@/lib/dates";
import type { portfolio } from "@/lib/finance/bills";

/** What went in each month, the last one lit. */
export function MonthBars({ months, currency }: { months: { month: DateString; amountMinor: number }[]; currency: string }) {
  const most = Math.max(...months.map((m) => m.amountMinor), 1);
  return (
    <ol aria-label="Invested each month" className="mt-4 flex h-28 items-end gap-2">
      {months.map((m, i) => (
        <li key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 text-xs text-text-muted">
          <span data-numeric className="text-[11px]">{m.amountMinor ? short(m.amountMinor, currency) : <span className="sr-only">nothing</span>}</span>
          <span aria-hidden className={`rise-in block w-full rounded-t-sm ${i === months.length - 1 ? "bg-accent" : "bg-surface-3"}`} style={{ height: `${Math.max(2, (Math.max(0, m.amountMinor) / most) * 60)}%` }} />
          <span>{MONTH_NAMES[parseDateString(m.month).month - 1].slice(0, 3)}</span>
        </li>
      ))}
    </ol>
  );
}

/** "₹15K": the whole figure is one tap away. */
const short = (minor: number, currency: string) => new Intl.NumberFormat(LOCALE, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(minor / 10 ** decimalsForCurrency(currency));

/** Put in, worth now, and the difference. */
export function InvestmentTotal({ total, currency }: { total: ReturnType<typeof portfolio>; currency: string }) {
  const money = (minor: number) => formatMoney(minor, { currency });
  return total.value === null ? (
    <p><span data-numeric className="block font-display text-3xl font-bold">{money(total.invested)}</span><span className="text-xs text-text-muted">put in so far. Say what it&apos;s worth to see how it&apos;s doing.</span></p>
  ) : (
    <p><span data-numeric className="block font-display text-3xl font-bold">{money(total.value)}</span>
      <span className="text-xs text-text-muted"><span data-numeric className={total.gain! >= 0 ? "text-good" : "text-text-secondary"}>{total.gain! >= 0 ? "Up" : "Down"} {money(Math.abs(total.gain!))}{total.gainPct !== null ? ` (${Math.abs(total.gainPct)}%)` : ""}</span> on {money(total.invested)} put in</span></p>
  );
}
