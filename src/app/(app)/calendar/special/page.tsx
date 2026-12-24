import { eq } from "drizzle-orm";
import { AddSpecialDay, DeleteSpecialDay } from "@/components/calendar/special-days-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { specialDays } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { userToday } from "@/lib/queries/today";
import { upcoming } from "@/lib/special-days";

export const metadata = { title: "Birthdays & anniversaries" };

export default async function SpecialDaysPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const rows = (await db.select().from(specialDays).where(eq(specialDays.userId, user.id))).map((r) => ({ ...r, ...upcoming(r, today) })).sort((a, b) => a.inDays - b.inDays);
  return (
    <div>
      <ModuleHeader module="events" title="Birthdays & anniversaries" back={{ href: "/calendar", label: "Calendar" }} />
      <Card className="mt-4"><AddSpecialDay /></Card>
      {rows.length ? (
        <Card className="mt-4 p-0">
          <ul className="divide-y divide-border text-sm">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <span>
                  <strong>{r.name}</strong> <span className="text-text-muted">{r.kind}{r.turns ? `, ${r.kind === "birthday" ? "turns" : "year"} ${r.turns}` : ""}</span>
                  <span className="block text-xs text-text-muted">{shortDate(r.date)} · {r.inDays === 0 ? "today" : r.inDays === 1 ? "tomorrow" : `in ${r.inDays} days`}</span>
                </span>
                <DeleteSpecialDay id={r.id} name={r.name} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
