"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { INPUT_CLASS } from "@/components/ui/form";
import { monthLabel } from "@/lib/dates";
import { monthsToTarget, targetDate } from "@/lib/finance/budgets";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull } from "@/lib/money";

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

  const label = "text-[0.9375rem] text-text-secondary", hero = "font-display text-[2.75rem] leading-tight font-bold";
  const never = months === null;

  return (
    <>
      <Card className="cut-card mt-3" aria-live="polite">
        {months === undefined ? (
          <><p className={label}>Net worth today</p><p data-numeric className={hero}>{fmt(currentMinor)}</p><p className={label}>Enter a target to see when you&apos;d get there.</p></>
        ) : months === 0 ? (
          <><p className={label}>Net worth today</p><p data-numeric className={hero}>{fmt(currentMinor)}</p><p className={label}>You&apos;re already past that target.</p></>
        ) : (
          <>
            <p className={label}>{never ? "At this pace" : "You get there in"}</p>
            <p className={hero}>{never ? "Not yet" : monthLabel(targetDate(today, months!))}</p>
            <p className={label}>{never ? "You won't reach it while nothing is left over each month." : <>About {months} month{months! > 1 ? "s" : ""} from now{base != null && base !== months ? `, ${Math.abs(base - months!)} ${months! < base ? "sooner" : "later"} than your usual pace` : ""}.</>}</p>
          </>
        )}
      </Card>
      <div className="mt-6 space-y-6">
        <label className="block text-sm text-text-secondary">Target amount
          <input className={INPUT_CLASS} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="500000" data-numeric />
        </label>
        <div>
          <label className="block text-[0.9375rem]">What if I saved {delta === 0 ? "the same" : `${fmt(Math.abs(delta) * step)} a month ${delta > 0 ? "more" : "less"}`}?
            <input type="range" min={-10} max={10} value={delta} onChange={(e) => setDelta(+e.target.value)} className="mt-1 h-11 w-full accent-accent" aria-label="Change in monthly saving" />
          </label>
          <p className="text-[0.9375rem] text-text-secondary">That is <strong data-numeric className="text-text">{fmt(monthly)}</strong> a month. You usually save about {fmt(baselineMinor)}.</p>
        </div>
        <p className="text-[0.8125rem] text-text-muted">A straight line from your last complete months. It ignores interest, one-off costs and changes in income.</p>
      </div>
    </>
  );
}
