import { Palette } from "lucide-react";
import { AddHobby, ArchiveHobby, DeleteHobby, LogHobbySession } from "@/components/mind/mind-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { Bars } from "@/components/ui/charts";
import { Rows } from "@/components/ui/rows";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { RemindMe } from "@/components/reminders/remind-me";
import { listReminders } from "@/lib/queries/reminders";
import { requireUser } from "@/lib/auth";
import { addDays, shortDate, startOfWeek } from "@/lib/dates";
import { weeklyCounts } from "@/lib/day-streak";
import { getHobbies } from "@/lib/queries/mind";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Hobbies" };
const WEEKS = 8;
/** Enough to put a wrong one right. */
const LATEST = 8;
const times = (n: number) => `${n} time${n === 1 ? "" : "s"}`;

export default async function HobbiesPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const weekStarts = Array.from({ length: WEEKS }, (_, i) => addDays(startOfWeek(today, 1), (i - (WEEKS - 1)) * 7));
  const list = await getHobbies(user.id, weekStarts[0]);
  const reminders = await listReminders(user.id);
  return (
    <div>
      <ModuleHeader module="hobbies" />
      {list.length ? null : <EmptyState icon={Palette} family="life" message="Name something you like doing. Atlas shows how often you really do it." />}
      <div className="mt-3"><AddHobby quiet={list.length > 0} /></div>
      <div className="panels mt-4 space-y-4">
        {list.sort((a, b) => Number(a.archived) - Number(b.archived)).map((h) => {
          const counts = weeklyCounts(h.dates, weekStarts), total = counts.reduce((a, b) => a + b, 0);
          // This week can still be empty without ending the run.
          const past = counts.slice(0, -1).reverse(), gap = past.indexOf(0);
          const weeks = (gap < 0 ? past.length : gap) + (counts[WEEKS - 1] ? 1 : 0);
          const run = weeks > 1 ? `${weeks === WEEKS ? `${weeks}+` : weeks} weeks in a row` : undefined;
          return (
            <section key={h.id}>
              <CardHeader title={h.name} action={<div className="flex shrink-0 items-center"><ArchiveHobby id={h.id} archived={h.archived} /><DeleteHobby id={h.id} name={h.name} /></div>} />
              <p className="text-[0.8125rem] text-text-muted">{h.archived ? "Archived" : `${times(total)} in ${WEEKS} weeks`}</p>
              {h.archived ? null : (
                <>
                  <div className="mt-2">
                    <Bars start="last" className="h-16" color="var(--f-life)" label={`${h.name}, week by week`} points={counts.map((c, i) => ({ value: c, shown: c ? times(c) : "Not yet", ...(i === WEEKS - 1 ? { label: "This week", note: run } : { label: `Week of ${shortDate(weekStarts[i])}`, ...(c ? {} : { shown: "Not once" }) }) }))} />
                  </div>
                  <LogHobbySession hobbyId={h.id} today={today} />
                  {h.sessions.length ? (
                    <details>
                      <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Latest times</summary>
                      <Rows>
                        {h.sessions.slice(0, LATEST).map((s) => {
                          const day = shortDate(s.date, { relativeTo: today });
                          return (
                            <li key={s.id} className="flex min-h-14 items-center gap-3 py-1">
                              <span className="min-w-0 flex-1"><span className="block text-[0.9375rem]">{day}{s.minutes ? `, ${s.minutes} min` : ""}</span>{s.note ? <span className="block text-[0.8125rem] text-text-muted [overflow-wrap:anywhere]">{s.note}</span> : null}</span>
                              <ActButton icon="delete" url={`/api/hobbies/${h.id}/sessions/${s.id}`} method="DELETE" ask={`Delete ${h.name} on ${day}?`} preview={s.note} aria-label={`Delete ${h.name} on ${day}`}>Delete</ActButton>
                            </li>
                          );
                        })}
                      </Rows>
                    </details>
                  ) : null}
                  <RemindMe kind="hobby" targetId={h.id} name={h.name} reminders={reminders} />
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
