import { ModuleHeader } from "@/components/module-scaffold";
import { ReminderManager } from "@/components/reminders/reminder-manager";
import { requireUser } from "@/lib/auth";
import { hhmmNow, nextTexts, nextUp } from "@/lib/reminders";
import { getReminderTargets, listReminders, reminderPlan } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Reminders" };

export default async function RemindersPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [reminders, targets, plan] = await Promise.all([
    listReminders(user.id),
    getReminderTargets(user.id, today),
    reminderPlan(user.id, today),
  ]);
  const now = hhmmNow(user.timezone);
  return (
    <div>
      <ModuleHeader title="Reminders" back={{ href: "/settings", label: "Settings" }} />
      <div className="mt-3"><ReminderManager reminders={reminders} up={nextUp(plan, today, now)} next={nextTexts(plan, today, now)} habits={targets.habits} tasks={targets.tasks} onPhone={process.env.ATLAS_DEVICE === "phone"} /></div>
    </div>
  );
}
