"use client";

import { useAct, FormError } from "@/components/ui/form";
import { formatMoney } from "@/lib/money";

export type MinimumCheckData = { id: string; name: string; minimumMinor: number; balanceMinor: number; lowestMinor: number; kept: boolean };

/** Your monthly tick, next to what the records say. It never decides for you: your bank's own figure is the real one. */
export function MinimumCheck({ data, currency, month, hidden = false }: { data: MinimumCheckData; currency: string; month: string; hidden?: boolean }) {
  const { act, error, pending } = useAct();
  const money = (n: number) => (hidden ? "••••" : formatMoney(n, { currency }));
  const dipped = data.lowestMinor < data.minimumMinor;
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={data.kept} disabled={pending} onChange={(e) => void act(`/api/finance/accounts/${data.id}/minimum`, "PUT", { kept: e.target.checked })} className="size-5 shrink-0 accent-accent" />
        <span>Kept {money(data.minimumMinor)} in {data.name} this {month}?</span>
      </label>
      <p className={`pl-8 text-xs ${dipped ? "text-warn" : "text-text-muted"}`}>
        {data.balanceMinor < data.minimumMinor ? `It's at ${money(data.balanceMinor)}. Add ${money(data.minimumMinor - data.balanceMinor)} to reach it.` : dipped ? `It dipped to ${money(data.lowestMinor)}, and is back at ${money(data.balanceMinor)}.` : `Lowest so far: ${money(data.lowestMinor)}.`}
      </p>
      <FormError error={error} />
    </div>
  );
}
