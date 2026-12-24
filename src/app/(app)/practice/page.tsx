import { desc, eq } from "drizzle-orm";
import { AddProblem, DeleteProblem } from "@/components/mind/practice-ui";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { practiceProblems } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { dayStreak } from "@/lib/day-streak";
import { tally } from "@/lib/overview";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Practice" };

export default async function PracticePage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const rows = await db.select().from(practiceProblems).where(eq(practiceProblems.userId, user.id)).orderBy(desc(practiceProblems.date), desc(practiceProblems.createdAt));
  const topics = tally(rows.map((r) => r.topic));
  const { current, best } = dayStreak(rows.map((r) => r.date), today);
  const byDay = new Map<string, typeof rows>();
  for (const r of rows.slice(0, 200)) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r]);
  return (
    <div>
      <ModuleHeader module="practice" />
      <p className="mt-1 text-sm text-text-muted">Problems you solved, with the topic and what you took from each. The daily count also feeds the &ldquo;Problems solved&rdquo; measure, so goals can follow it.</p>
      <Card className="mt-4"><AddProblem today={today} topics={topics.map((t) => t.key)} /></Card>
      <Card className="mt-4 text-sm">
        <p><strong>{rows.length}</strong> solved · <strong>{current}</strong>-day streak (best {best})</p>
        {topics.length ? <p className="mt-1 text-text-secondary">By topic: {topics.slice(0, 8).map((t) => `${t.key} ${t.count}`).join(" · ")}</p> : null}
      </Card>
      <div className="mt-4 space-y-3">
        {[...byDay].map(([day, items]) => (
          <section key={day}>
            <h2 className="mb-1 text-xs font-medium text-text-muted">{day} · {items.length} solved</h2>
            <Card className="p-0"><ul className="divide-y divide-border">
              {items.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p><strong>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{r.title}</a> : r.title}</strong> <span className="text-xs text-text-muted">{[r.difficulty, r.topic, r.platform].filter(Boolean).join(" · ")}</span></p>
                    {r.note ? <p className="mt-1 whitespace-pre-wrap text-text-secondary">{r.note}</p> : null}
                  </div>
                  <DeleteProblem id={r.id} title={r.title} />
                </li>
              ))}
            </ul></Card>
          </section>
        ))}
      </div>
    </div>
  );
}
