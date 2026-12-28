import { notFound } from "next/navigation";
import { SpecialDayForm } from "@/components/calendar/special-days-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getSpecialDays } from "@/lib/queries/calendar";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Edit birthday or anniversary" };

export default async function SpecialDayPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const today = userToday(user.timezone);
  const day = (await getSpecialDays(user.id, today)).find((d) => d.id === id);
  if (!day) notFound();
  return (
    <div>
      <ModuleHeader
        module="events"
        title={day.name}
        back={{ href: "/calendar/special", label: "Birthdays & anniversaries" }}
        actions={<ActButton icon="delete" url={`/api/special-days/${day.id}`} method="DELETE" goTo="/calendar/special" ask={`Delete “${day.name}”?`} aria-label={`Delete ${day.name}`}>Delete</ActButton>}
      />
      <Card className="mt-4"><SpecialDayForm today={today} initial={{ id: day.id, kind: day.kind, name: day.name, month: day.month, day: day.day, year: day.year }} /></Card>
    </div>
  );
}
