import Link from "next/link";
import { Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { TaskList } from "@/components/tasks/task-list";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getOpenTasks, getRecentlyDone } from "@/lib/queries/tasks";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);

  const [open, done] = await Promise.all([
    getOpenTasks(user.id),
    getRecentlyDone(user.id, today),
  ]);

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

      {done.length > 0 ? (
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
                  className="-mx-1 flex items-center gap-3 rounded-lg px-1 py-2 text-sm text-text-muted hover:bg-surface-2"
                >
                  <span className="truncate line-through">{task.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          {/*
            A fortnight, not everything. The point of seeing finished work is
            the sense that the week went somewhere; a complete archive doesn't
            deliver that and gets slower every month.
          */}
          <p className="mt-3 text-xs text-text-muted">
            The last two weeks.
          </p>
        </Card>
      ) : null}
    </div>
  );
}
