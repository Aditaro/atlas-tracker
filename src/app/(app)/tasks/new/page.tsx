import { ModuleHeader } from "@/components/module-scaffold";
import { TaskForm } from "@/components/tasks/task-form";
import { requireUser } from "@/lib/auth";
import { getProjects } from "@/lib/queries/tasks";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "New task" };

export default async function NewTaskPage() {
  const user = await requireUser();
  const projects = await getProjects(user.id);

  return (
    <div>
      <ModuleHeader
        module="tasks"
        title="New task"
        back={{ href: "/tasks", label: "Tasks" }}
      />
      <TaskForm projects={projects} today={userToday(user.timezone)} />
    </div>
  );
}
