import { ModuleHeader } from "@/components/module-scaffold";
import { GoalForm } from "@/components/goals/goal-form";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getGoalSources } from "@/lib/queries/goals";
import { getProjects } from "@/lib/queries/tasks";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "New goal" };

export default async function NewGoalPage({ searchParams }: { searchParams: Promise<{ by?: string; project?: string | string[] }> }) {
  const user = await requireUser();
  const { by, project: from } = await searchParams;
  const [sources, projects] = await Promise.all([getGoalSources(user.id), getProjects(user.id, isUuid(from) ? from : null)]);
  const today = userToday(user.timezone), project = projects.find((p) => p.id === from);
  return (
    <div>
      <ModuleHeader title="New goal" back={project ? { href: `/projects/${project.id}`, label: project.name } : { href: "/goals", label: "Goals" }} />
      <GoalForm sources={sources} today={today} notes={by === "notes"} projects={projects} project={project?.id} />
    </div>
  );
}
