import { notFound } from "next/navigation";
import { ModuleHeader } from "@/components/module-scaffold";
import { ActButton } from "@/components/ui/act-button";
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
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string | string[] }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  // A mistyped URL is a 404, not a 500 from a uuid cast.
  if (!isUuid(id)) notFound();

  const task = await getTask(user.id, id);
  if (!task) notFound();

  const [projects, reminders] = await Promise.all([getProjects(user.id, task.projectId), listReminders(user.id)]);
  const done = task.status === "done";
  // Opened from its project, it goes back there.
  const back = (await searchParams).from === "project" && task.projectId ? { href: `/projects/${task.projectId}`, label: task.projectName ?? "Project" } : { href: "/tasks", label: "Tasks" };

  return (
    <div>
      <ModuleHeader
        module="tasks"
        title={done ? "Done" : "Task"}
        back={back}
        actions={<ActButton icon="delete" url={`/api/tasks/${task.id}`} method="DELETE" goTo={back.href} ask={`Delete “${task.title}”? Its notes and reminders go too.${task.recurrenceRule ? (done ? " The other repeats stay." : " It stops repeating. Ones you finished stay.") : ""}`} preview={task.notes} aria-label={`Delete ${task.title}`}>Delete</ActButton>}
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
          {/* The XP goes back with it, or ticking and unticking would earn it forever. */}
          <div className="mt-3"><ActButton url={`/api/tasks/${task.id}/complete?undo=1`} method="POST" variant="surface">Put it back</ActButton></div>
        </Card>
      ) : (
        <TaskForm
          projects={projects}
          today={userToday(user.timezone)}
          goTo={back.href}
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
    </div>
  );
}
