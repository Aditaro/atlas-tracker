import { CountUp } from "@/components/ui/count-up";
import { Code2 } from "lucide-react";
import { ByMonth, DayOf } from "@/components/mind/by-month";
import { AddProblem, DeleteProblem } from "@/components/mind/practice-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { dayStreak } from "@/lib/day-streak";
import { tally } from "@/lib/overview";
import { getPracticeProblems } from "@/lib/queries/mind";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Practice" };

export default async function PracticePage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const rows = await getPracticeProblems(user.id);
  const topics = tally(rows.map((r) => r.topic)), most = topics[0]?.count ?? 0;
  const { current, best } = dayStreak(rows.map((r) => r.date), today);
  const [big, said, beside] = current
    ? [current, current === 1 ? "day in a row" : "days in a row", `Your best is ${best}. ${rows.length} solved in all.`]
    : [rows.length, rows.length === 1 ? "problem solved" : "problems solved", `Your best run is ${best} ${best === 1 ? "day" : "days"}.`];
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="practice" />
      {rows.length ? (
        <div><Card className="cut-card bg-mind/20 p-5">
          <p className="flex items-baseline gap-2.5"><span data-numeric className={`font-display text-6xl leading-none font-bold ${current ? "text-spark" : ""}`}><CountUp>{big}</CountUp></span><span className="font-display text-xl font-bold">{said}</span></p>
          <p className="mt-2 text-[0.9375rem] text-text-secondary">{beside}</p>
        </Card></div>
      ) : <EmptyState icon={Code2} family="mind" message="No problems yet. Log one you solved, and what you took from it." />}

      <section>
        <CardHeader title="Log a problem" />
        <AddProblem today={today} topics={topics.map((t) => t.key)} />
        <p className="mt-3 text-[0.8125rem] text-text-muted">The daily count feeds the &ldquo;Problems solved&rdquo; measure, so goals can follow it.</p>
      </section>

      {topics.length > 1 ? (
        <section>
          <CardHeader title={most > topics[1].count ? `Mostly ${topics[0].key}` : "By topic"} />
          <ul className="space-y-2.5">
            {topics.slice(0, 8).map((t) => (
              <li key={t.key} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-[0.9375rem]">
                <span className="truncate">{t.key}</span>
                <span aria-hidden className={`h-2.5 ${t.count === most ? "bg-mind" : "bg-mind/40"}`} style={{ width: `${(t.count / most) * 100}%` }} />
                <span data-numeric className="text-right font-semibold">{t.count}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {rows.length ? (
        <section>
          <CardHeader title="Solved" />
          <ByMonth rows={rows.slice(0, 200)} today={today}>
            {(r) => (
              <li key={r.id} className="flex items-start gap-3 py-2">
                <span className="flex pt-2"><DayOf date={r.date} /></span>
                <div className="min-w-0 flex-1 py-2">
                  <p className="text-[0.9375rem] leading-5 font-medium break-words">{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="tap text-accent">{r.title}</a> : r.title}</p>
                  <p className="text-[0.8125rem] text-text-muted">{[r.difficulty, r.topic, r.platform === "leetcode" ? null : r.platform].filter(Boolean).join(", ")}</p>
                  {r.note ? <p className="mt-1 text-[0.8125rem] leading-[1.45] break-words whitespace-pre-wrap text-text-secondary">{r.note}</p> : null}
                </div>
                <DeleteProblem id={r.id} title={r.title} note={r.note} />
              </li>
            )}
          </ByMonth>
        </section>
      ) : null}
    </div>
  );
}
