import { notFound } from "next/navigation";
import { ModuleHeader } from "@/components/module-scaffold";
import { DeleteTask } from "@/components/tasks/delete-task";
import { ReopenTask } from "@/components/tasks/reopen-task";
import { TaskForm } from "@/components/tasks/task-form";
import { Card } from "@/components/ui/card";
import { RemindMe } from "@/components/reminders/remind-me";
import { listReminders } from "@/lib/queries/reminders";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getProjects, getTask } from "@/lib/queries/tasks";
import { userToday } from "@/lib/queries/today";
import { repeatKeyFor } from "@/lib/tasks/shared";

export const metadata = { title: "Task" };

export default async function TaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  // A mistyped URL is a 404, not a 500 from a uuid cast.
  if (!isUuid(id)) notFound();

  const task = await getTask(user.id, id);
  if (!task) notFound();

  const [projects, reminders] = await Promise.all([getProjects(user.id), listReminders(user.id)]);
  const done = task.status === "done";

  return (
    <div>
      <ModuleHeader
        module="tasks"
        title={done ? "Done" : "Task"}
        back={{ href: "/tasks", label: "Tasks" }}
      />

      {done ? (
        <Card className="mt-4">
          <p className="text-sm">
            <span className="line-through">{task.title}</span>
          </p>
          {task.repeatLabel ? (
            <p className="mt-2 text-sm text-text-secondary">
              This repeats {task.repeatLabel}, so the next one is already on
              your list.
            </p>
          ) : null}
          <ReopenTask id={task.id} />
        </Card>
      ) : (
        <TaskForm
          projects={projects}
          today={userToday(user.timezone)}
          initial={{
            id: task.id,
            title: task.title,
            notes: task.notes ?? "",
            scheduledFor: task.scheduledFor ?? "",
            priority: task.priority,
            projectId: task.projectId,
            repeat: repeatKeyFor(task.recurrenceRule),
          }}
        />
      )}

      {!done && task.scheduledFor ? <Card className="mt-4 py-2"><RemindMe kind="task" targetId={task.id} name={task.title} reminders={reminders} /></Card> : null}
      <DeleteTask id={task.id} repeats={Boolean(task.recurrenceRule)} />
    </div>
  );
}
