import Link from "next/link";
import { ArrowLeft, Bell } from "lucide-react";
import { ReminderManager } from "@/components/reminders/reminder-manager";
import { requireUser } from "@/lib/auth";
import { getReminderTargets, listReminders } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Reminders" };

export default async function RemindersPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [reminders, targets] = await Promise.all([
    listReminders(user.id),
    getReminderTargets(user.id, today),
  ]);
  return (
    <div>
      <header className="pt-2 pb-1">
        <Link href="/settings" className="-mt-1 inline-flex min-h-11 items-center gap-1 text-sm text-text-muted hover:text-text"><ArrowLeft className="size-4" />Settings</Link>
        <div className="flex items-center gap-2"><Bell className="size-5 text-text-secondary" aria-hidden /><h1 className="font-display text-3xl font-bold">Reminders</h1></div>
      </header>
      <div className="mt-4"><ReminderManager reminders={reminders} habits={targets.habits} tasks={targets.tasks} onPhone={process.env.ATLAS_DEVICE === "phone"} /></div>
    </div>
  );
}
