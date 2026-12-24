import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { addMonths, monthLabel, startOfMonth, shortDate } from "@/lib/dates";
import { parseMonthParam } from "@/lib/goal-cadence";
import { getMonthLookback } from "@/lib/queries/goal-lookback";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Goals look-back" };

export default async function GoalsReviewPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const { month } = await searchParams;
  const monthStart = parseMonthParam(month) ?? startOfMonth(today);
  const prev = addMonths(monthStart, -1).slice(0, 7);
  const next = addMonths(monthStart, 1).slice(0, 7);
  const rows = await getMonthLookback(user.id, monthStart, today);
  const blockers = rows.flatMap((g) => g.checkins.filter((c) => c.blockers).map((c) => ({ goal: g.title, weekStart: c.weekStart, text: c.blockers! })));

  return (
    <div>
      <header className="pt-2 pb-1">
        <Link href="/goals" className="mb-2 inline-flex items-center gap-1 text-sm text-text-muted hover:text-text"><ArrowLeft className="size-4" />Goals</Link>
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-3xl font-bold">{monthLabel(monthStart)}</h1>
          <nav className="flex gap-1" aria-label="Month">
            <Link href={`/goals/review?month=${prev}`} aria-label="Previous month" className="rounded-card border border-border p-2 hover:bg-surface"><ChevronLeft className="size-4" /></Link>
            <Link href={`/goals/review?month=${next}`} aria-label="Next month" className="rounded-card border border-border p-2 hover:bg-surface"><ChevronRight className="size-4" /></Link>
          </nav>
        </div>
      </header>
      <p className="mt-1 text-sm text-text-muted">How each goal went this month, from your own check-ins and records.</p>
      {rows.length === 0 ? <p className="py-10 text-center text-sm text-text-muted">No goals yet.</p> : (
        <div className="mt-4 space-y-3">
          {rows.map((g) => (
            <Card key={g.id} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-medium">{g.title}</h2>
                <span className="text-xs text-text-muted capitalize">{g.status}</span>
              </div>
              {g.cadence ? (
                <p className="text-sm">
                  {g.cadence.kind === "weekly"
                    ? <>Hit the weekly target of {g.cadence.target} in <strong>{g.cadence.met} of {g.cadence.total}</strong> finished weeks.</>
                    : <>Monthly target {g.cadence.target}: reached <strong>{g.cadence.current}</strong>{g.cadence.met ? " (met)" : g.cadence.inProgress ? " so far" : " (missed)"}.</>}
                  {g.cadence.inProgress && g.cadence.kind === "weekly" ? " This week is still running." : null}
                </p>
              ) : null}
              {g.checkinSummary.count > 0 ? (
                <p className="text-sm text-text-secondary">
                  {g.checkinSummary.count} check-in{g.checkinSummary.count > 1 ? "s" : ""}, average confidence {g.checkinSummary.averageConfidence}/5
                  {g.checkinSummary.change !== null ? ` (${g.checkinSummary.change > 0 ? "+" : ""}${g.checkinSummary.change} from first to last)` : ""}.
                </p>
              ) : <p className="text-sm text-text-muted">No check-ins this month.</p>}
              {g.milestones.length > 0 ? (
                <ul className="text-sm">
                  {g.milestones.map((m) => (
                    <li key={m.id} className="flex justify-between gap-2">
                      <span>{m.title}</span>
                      <span className="text-text-muted">{m.status === "done" ? "done" : m.status === "overdue" ? "overdue" : "due"} · {shortDate(m.dueOn)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          ))}
          {blockers.length > 0 ? (
            <Card>
              <h2 className="mb-2 font-medium">What got in the way</h2>
              <ul className="space-y-1 text-sm">
                {blockers.map((b, i) => <li key={i}><span className="text-text-muted">{b.goal}, week of {shortDate(b.weekStart)}:</span> {b.text}</li>)}
              </ul>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
