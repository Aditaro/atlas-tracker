import { desc, eq, inArray } from "drizzle-orm";
import { AddEntry, AddInvestment, ArchiveInvestment, DeleteInvestment } from "@/components/finance/bills-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { investmentEntries, investments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { investmentSummary } from "@/lib/finance/bills";
import { formatMoney } from "@/lib/money";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Investments" };

export default async function InvestmentsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const list = await db.select().from(investments).where(eq(investments.userId, user.id)).orderBy(desc(investments.createdAt));
  const entries = list.length ? await db.select().from(investmentEntries).where(inArray(investmentEntries.investmentId, list.map((i) => i.id))).orderBy(desc(investmentEntries.date), desc(investmentEntries.createdAt)) : [];
  const cur = user.currency;
  const m = (n: number) => formatMoney(n, { currency: cur });
  return (
    <div>
      <ModuleHeader module="finance" title="Investments" back={{ href: "/finance", label: "Money" }} />
      <p className="mt-1 text-sm text-text-muted">Kept apart from your accounts. Record what you put in, and now and then what it&apos;s worth; gain is the difference.</p>
      <Card className="mt-4"><AddInvestment /></Card>
      <div className="mt-4 space-y-3">
        {list.map((inv) => {
          const mine = entries.filter((e) => e.investmentId === inv.id);
          const s = investmentSummary(mine);
          return (
            <Card key={inv.id} className={inv.archived ? "opacity-60" : ""}>
              <div className="flex items-center justify-between gap-2"><h2 className="font-medium">{inv.name} <span className="text-xs font-normal text-text-muted">{inv.kind}</span></h2><div className="flex items-center gap-1"><ArchiveInvestment id={inv.id} archived={inv.archived} /><DeleteInvestment id={inv.id} name={inv.name} /></div></div>
              <p className="mt-1 text-sm">Put in <strong>{m(s.invested)}</strong>{s.value !== null ? <> · worth <strong>{m(s.value)}</strong> <span className="text-text-muted">({s.valueDate})</span> · {s.gain! >= 0 ? "up" : "down"} <strong>{m(Math.abs(s.gain!))}</strong>{s.gainPct !== null ? ` (${s.gainPct}%)` : ""}</> : <span className="text-text-muted"> · no value recorded yet</span>}</p>
              {inv.archived ? null : <div className="mt-2"><AddEntry investmentId={inv.id} today={today} currency={user.currency} /></div>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
