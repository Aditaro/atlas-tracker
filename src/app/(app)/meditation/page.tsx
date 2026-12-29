import { Flower2 } from "lucide-react";
import { ByMonth, DayOf } from "@/components/mind/by-month";
import { DeleteMeditation, MeditationTimer } from "@/components/mind/mind-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Bars } from "@/components/ui/charts";
import { Row } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { addDays, eachDay, shortDate } from "@/lib/dates";
import { dayStreak } from "@/lib/day-streak";
import { inHours } from "@/lib/overview";
import { getMeditations } from "@/lib/queries/mind";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Meditation" };

export default async function MeditationPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const rows = await getMeditations(user.id);
  const { current, best } = dayStreak(rows.map((r) => r.date), today);
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  const fortnight = eachDay(addDays(today, -13), today).map((date) => {
    const value = rows.reduce((s, r) => s + (r.date === date ? r.minutes : 0), 0);
    return { label: shortDate(date), value, shown: `${value} min` };
  });
  const days = fortnight.filter((day) => day.value).length;
  return (
    <div className="panels space-y-4">
      <ModuleHeader module="meditation" />
      <div><Card className="cut-card bg-mind/20 p-5"><MeditationTimer today={today} /></Card></div>
      {rows.length ? (
        <p className="text-[0.9375rem] text-text-secondary">{current ? <><strong className="font-semibold text-spark">{current} {current === 1 ? "day" : "days"} in a row.</strong> </> : null}Your best is {best}.</p>
      ) : <EmptyState icon={Flower2} family="mind" message="Nothing here yet. Pick how long, then press Begin." />}
      {days ? (
        <section>
          <CardHeader title={`You sat on ${days} of the last 14 days`} />
          <Bars points={fortnight} label="Minutes a day" color="var(--f-mind)" className="h-24" />
        </section>
      ) : null}
      {rows.length ? (
        <section>
          <CardHeader title="Sessions" action={<span data-numeric className="text-[0.8125rem] text-text-muted">{rows.length} in all, {inHours(total)}</span>} />
          <ByMonth rows={rows.slice(0, 60)} today={today}>
            {(r) => <Row key={r.id} lead={<DayOf date={r.date} />} title={`${r.minutes} min${r.kind ? `, ${r.kind}` : ""}`} detail={r.note ? <span className="whitespace-normal">{r.note}</span> : undefined}><DeleteMeditation id={r.id} minutes={r.minutes} date={r.date} note={r.note} /></Row>}
          </ByMonth>
        </section>
      ) : null}
    </div>
  );
}
