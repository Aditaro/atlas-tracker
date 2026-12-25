import { ModuleHeader } from "@/components/module-scaffold";
import { ProjectForm } from "@/components/projects/project-form";

export const metadata = { title: "New project" };

export default function NewProjectPage() {
  return (
    <div>
      <ModuleHeader module="projects" title="New project" back={{ href: "/projects", label: "Projects" }} />
      <ProjectForm />
    </div>
  );
}
