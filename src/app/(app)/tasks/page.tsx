import Link from "next/link";
import { Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { TaskList } from "@/components/tasks/task-list";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getOpenTasks, getRecentlyDone } from "@/lib/queries/tasks";
import { getUserPreferences } from "@/lib/queries/settings";
import { getStorageCounts } from "@/lib/queries/storage";
import { userToday } from "@/lib/queries/today";
import { storageCutoff } from "@/lib/storage";

export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);

  const preferences = await getUserPreferences(user.id);
  const cutoff = storageCutoff(today, preferences.storageDays);
  const [open, done, counts] = await Promise.all([
    getOpenTasks(user.id),
    getRecentlyDone(user.id, user.timezone, cutoff),
    getStorageCounts(user.id, user.timezone, today),
  ]);
  const storedCount = counts.tasks;

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="tasks" title="Tasks" />
        <Link
          href="/tasks/new"
          className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}
        >
          <Plus className="size-4" />
          New
        </Link>
      </div>

      <TaskList tasks={open} today={today} />

      {done.length > 0 || storedCount > 0 ? (
        <Card className="mt-3">
          <CardHeader
            title="Done lately"
            action={
              <span data-numeric className="text-xs text-text-muted">
                {done.length}
              </span>
            }
          />
          <ul className="divide-y divide-border">
            {done.slice(0, 8).map((task) => (
              <li key={task.id}>
                <Link
                  href={`/tasks/${task.id}`}
                  className="-mx-1 flex min-h-11 items-center gap-3 rounded-lg px-1 py-2 text-sm text-text-muted hover:bg-surface-2"
                >
                  <span className="truncate line-through">{task.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          {storedCount > 0 ? (
            <Link href="/storage?kind=tasks" className="mt-2 inline-flex min-h-11 items-center text-xs text-text-muted hover:text-text">
              {storedCount} older {storedCount === 1 ? "one" : "ones"} in storage
            </Link>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
