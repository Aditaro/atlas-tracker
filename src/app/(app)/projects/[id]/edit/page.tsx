import { notFound } from "next/navigation";
import { ModuleHeader } from "@/components/module-scaffold";
import { ProjectForm } from "@/components/projects/project-form";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getProjectSummaries } from "@/lib/queries/projects";

export const metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [project] = await getProjectSummaries(user.id, Promise.resolve([]), id);
  if (!project) notFound();
  return (
    <div>
      <ModuleHeader module="projects" title="Edit project" back={{ href: `/projects/${id}`, label: project.name }} />
      <ProjectForm initial={project} />
    </div>
  );
}
