import Link from "next/link";
import { and, asc, eq, gte, isNull, notInArray } from "drizzle-orm";
import { ArrowLeft, Bell } from "lucide-react";
import { ReminderManager } from "@/components/reminders/reminder-manager";
import { db } from "@/db";
import { habits, tasks } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { listReminders } from "@/lib/queries/reminders";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Reminders" };

export default async function RemindersPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [reminders, habitRows, taskRows] = await Promise.all([
    listReminders(user.id),
    db.select({ id: habits.id, name: habits.name }).from(habits)
      .where(and(eq(habits.userId, user.id), eq(habits.archived, false), eq(habits.kind, "build"))).orderBy(asc(habits.sort)),
    db.select({ id: tasks.id, name: tasks.title }).from(tasks)
      .where(and(eq(tasks.userId, user.id), gte(tasks.scheduledFor, today), isNull(tasks.completedAt), notInArray(tasks.status, ["done", "cancelled"])))
      .orderBy(asc(tasks.scheduledFor)).limit(100),
  ]);
  return (
    <div>
      <header className="pt-2 pb-1">
        <Link href="/settings" className="-mt-1 inline-flex min-h-11 items-center gap-1 text-sm text-text-muted hover:text-text"><ArrowLeft className="size-4" />Settings</Link>
        <div className="flex items-center gap-2"><Bell className="size-5 text-text-secondary" aria-hidden /><h1 className="font-display text-3xl font-bold">Reminders</h1></div>
      </header>
      <div className="mt-4"><ReminderManager reminders={reminders} habits={habitRows} tasks={taskRows} onPhone={process.env.ATLAS_DEVICE === "phone"} /></div>
    </div>
  );
}
