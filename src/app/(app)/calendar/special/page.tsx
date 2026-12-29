import { Pencil } from "lucide-react";
import Link from "next/link";
import { SpecialDayForm } from "@/components/calendar/special-days-form";
import { MonthMark } from "@/components/calendar/upcoming-events";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { getSpecialDays } from "@/lib/queries/calendar";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Birthdays & anniversaries" };

export default async function SpecialDaysPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const rows = await getSpecialDays(user.id, today);
  return (
    <div>
      <ModuleHeader module="events" title="Birthdays & anniversaries" back={{ href: "/calendar", label: "Calendar" }} />
      {rows.length ? (
        <div className="panels mt-3"><section><CardHeader title="Days to remember" /><Rows className="-my-2">
          {rows.map((r) => (
            <Row
              key={r.id} lead={<MonthMark date={r.date} />} title={r.name}
              detail={`${r.kind === "birthday" ? "Birthday" : "Anniversary"}${r.turns ? `, ${r.kind === "birthday" ? "turns" : "year"} ${r.turns}` : ""}`}
              end={<span className="text-[0.8125rem] font-normal text-text-muted">{r.inDays === 0 ? "Today" : r.inDays === 1 ? "Tomorrow" : `${r.inDays} days`}</span>}
            >
              <Link href={`/calendar/special/${r.id}`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${r.name}`}><Pencil className="size-[1.125rem]" /></Link>
              <ActButton icon="delete" url={`/api/special-days/${r.id}`} method="DELETE" ask={`Delete “${r.name}”?`} aria-label={`Delete ${r.name}`}>Delete</ActButton>
            </Row>
          ))}
        </Rows></section></div>
      ) : <p className="mt-3 text-[0.9375rem] text-text-secondary">Add the days you never want to forget. They show on the calendar each year.</p>}
      <Card className="cut-card mt-4 p-5">
        <h2 className="mb-3 text-base font-semibold">Add one</h2>
        <SpecialDayForm today={today} />
      </Card>
    </div>
  );
}
