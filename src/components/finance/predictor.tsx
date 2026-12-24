"use client";

import { useState } from "react";
import { monthLabel } from "@/lib/dates";
import { monthsToTarget, targetDate } from "@/lib/finance/budgets";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull } from "@/lib/money";

const INPUT = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm";

/** When does current + monthly saving reach a target? The slider tests "what if I saved more (or less)". */
export function Predictor({ currentMinor, baselineMinor, currency, today }: { currentMinor: number; baselineMinor: number; currency: string; today: string }) {
  const [target, setTarget] = useState("");
  const [delta, setDelta] = useState(0);
  const targetMinor = parseMoneyOrNull(target, { decimals: decimalsForCurrency(currency) });
  const step = Math.max(10000, Math.round(Math.abs(baselineMinor) / 10 / 10000) * 10000 || 10000);
  const monthly = baselineMinor + delta * step;
  const months = targetMinor ? monthsToTarget({ currentMinor, targetMinor, monthlyMinor: monthly }) : undefined;
  const base = targetMinor ? monthsToTarget({ currentMinor, targetMinor, monthlyMinor: baselineMinor }) : undefined;
  const fmt = (m: number) => formatMoney(m, { currency });

  return (
    <div className="space-y-4 text-sm">
      <p>Net worth today <strong>{fmt(currentMinor)}</strong> · usual monthly saving <strong>{fmt(baselineMinor)}</strong> <span className="text-text-muted">(average of your last complete months)</span></p>
      <label className="block">Target amount
        <input className={INPUT} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. 500000" />
      </label>
      <label className="block">What if I saved {delta === 0 ? "the same" : `${fmt(Math.abs(delta) * step)} a month ${delta > 0 ? "more" : "less"}`}?
        <input type="range" min={-10} max={10} value={delta} onChange={(e) => setDelta(+e.target.value)} className="mt-2 w-full" aria-label="Change in monthly saving" />
      </label>
      <p>Monthly saving in this scenario: <strong>{fmt(monthly)}</strong></p>
      {months === undefined ? <p className="text-text-muted">Enter a target to see when you&apos;d get there.</p>
        : months === 0 ? <p>You&apos;re already past that target.</p>
        : months === null ? <p className="text-critical">At this pace you won&apos;t reach it: monthly saving isn&apos;t positive.</p>
        : (
          <p>
            About <strong>{months} month{months > 1 ? "s" : ""}</strong>, by <strong>{monthLabel(targetDate(today, months))}</strong>
            {base != null && base !== months ? ` (${Math.abs(base - months)} ${months < base ? "sooner" : "later"} than your usual pace)` : ""}.
          </p>
        )}
      <p className="text-xs text-text-muted">A straight-line estimate from past months; it ignores interest, one-off costs and income changes.</p>
    </div>
  );
}
