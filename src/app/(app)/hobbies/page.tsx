import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { AddHobby, ArchiveHobby, DeleteHobby, LogHobbySession } from "@/components/mind/mind-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { hobbies, hobbySessions } from "@/db/schema";
import { RemindMe } from "@/components/reminders/remind-me";
import { listReminders } from "@/lib/queries/reminders";
import { requireUser } from "@/lib/auth";
import { addDays, startOfWeek } from "@/lib/dates";
import { weeklyCounts } from "@/lib/day-streak";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Hobbies" };
const WEEKS = 8;

export default async function HobbiesPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const weekStarts = Array.from({ length: WEEKS }, (_, i) => addDays(startOfWeek(today, 1), (i - (WEEKS - 1)) * 7));
  const list = await db.select().from(hobbies).where(eq(hobbies.userId, user.id)).orderBy(desc(hobbies.createdAt));
  const reminders = await listReminders(user.id);
  const sessions = list.length ? await db.select().from(hobbySessions).where(and(inArray(hobbySessions.hobbyId, list.map((h) => h.id)), gte(hobbySessions.date, weekStarts[0]))) : [];
  return (
    <div>
      <ModuleHeader module="hobbies" />
      <p className="mt-1 text-sm text-text-muted">How often you actually do the things you like. Logging a session is optional detail on top.</p>
      <Card className="mt-4"><AddHobby /></Card>
      <div className="mt-4 space-y-3">
        {list.sort((a, b) => Number(a.archived) - Number(b.archived)).map((h) => {
          const dates = sessions.filter((s) => s.hobbyId === h.id).map((s) => s.date);
          const counts = weeklyCounts(dates, weekStarts);
          const max = Math.max(1, ...counts);
          // This week can still be empty without ending the run.
          const past = counts.slice(0, -1).reverse(), gap = past.indexOf(0);
          const weeks = (gap < 0 ? past.length : gap) + (counts[WEEKS - 1] ? 1 : 0);
          return (
            <Card key={h.id} className={h.archived ? "opacity-60" : ""}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-medium">{h.name}</h2>
                <div className="flex items-center gap-1"><ArchiveHobby id={h.id} archived={h.archived} /><DeleteHobby id={h.id} name={h.name} /></div>
              </div>
              <div className="mt-2 flex h-12 items-end gap-1" role="img" aria-label={`Sessions per week, last ${WEEKS} weeks: ${counts.join(", ")}`}>
                {counts.map((c, i) => <div key={i} className="flex-1 rounded-sm bg-accent/70" style={{ height: `${Math.max(4, (c / max) * 100)}%`, opacity: c ? 1 : 0.2 }} title={`${c}`} />)}
              </div>
              <p className="mt-1 text-xs text-text-muted">{counts[WEEKS - 1]} this week · {counts.reduce((a, b) => a + b, 0)} in {WEEKS} weeks{weeks > 1 ? <span className="font-medium text-spark"> · {weeks === WEEKS ? `${weeks}+` : weeks} weeks in a row</span> : null}</p>
              {h.archived ? null : <><LogHobbySession hobbyId={h.id} today={today} /><RemindMe kind="hobby" targetId={h.id} name={h.name} reminders={reminders} /></>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
