import { Pencil } from "lucide-react";
import Link from "next/link";
import { SpecialDayForm } from "@/components/calendar/special-days-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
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
      <Card className="mt-4"><SpecialDayForm today={today} /></Card>
      {rows.length ? (
        <Card className="mt-4 p-0">
          <ul className="divide-y divide-border text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2 pr-1 pl-4">
                <span className="min-w-0 break-words">
                  <strong>{r.name}</strong> <span className="text-text-muted">{r.kind}{r.turns ? `, ${r.kind === "birthday" ? "turns" : "year"} ${r.turns}` : ""}</span>
                  <span className="block text-xs text-text-muted">{shortDate(r.date)} · {r.inDays === 0 ? "today" : r.inDays === 1 ? "tomorrow" : `in ${r.inDays} days`}</span>
                </span>
                <span className="flex shrink-0">
                  <Link href={`/calendar/special/${r.id}`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${r.name}`}><Pencil className="size-[1.125rem]" /></Link>
                  <ActButton icon="delete" url={`/api/special-days/${r.id}`} method="DELETE" ask={`Delete “${r.name}”?`} aria-label={`Delete ${r.name}`}>Delete</ActButton>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
