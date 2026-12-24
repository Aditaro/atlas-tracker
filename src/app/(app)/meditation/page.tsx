import { desc, eq } from "drizzle-orm";
import { DeleteMeditation, MeditationTimer } from "@/components/mind/mind-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { meditationSessions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { dayStreak } from "@/lib/day-streak";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Meditation" };

export default async function MeditationPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const rows = await db.select().from(meditationSessions).where(eq(meditationSessions.userId, user.id)).orderBy(desc(meditationSessions.date), desc(meditationSessions.createdAt));
  const { current, best } = dayStreak(rows.map((r) => r.date), today);
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  return (
    <div>
      <ModuleHeader module="meditation" />
      <Card className="mt-4"><MeditationTimer today={today} /></Card>
      <Card className="mt-4 text-sm">
        <p><strong>{current}</strong>-day streak · best <strong>{best}</strong> · <strong>{total}</strong> minutes in total · {rows.length} sessions</p>
      </Card>
      {rows.length ? (
        <Card className="mt-4 p-0">
          <ul className="divide-y divide-border">
            {rows.slice(0, 60).map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p><strong>{r.minutes} min</strong> <span className="text-text-muted">{r.date}{r.kind ? ` · ${r.kind}` : ""}</span></p>
                  {r.note ? <p className="text-text-secondary">{r.note}</p> : null}
                </div>
                <DeleteMeditation id={r.id} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
