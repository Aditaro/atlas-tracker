import Link from "next/link";
import { Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { ProjectLine } from "@/components/projects/project-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getProjectSummaries } from "@/lib/queries/projects";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const projects = await getProjectSummaries(user.id, getGoalSummaries(user.id, today));
  const going = projects.filter((p) => !p.finishedOn), finished = projects.filter((p) => p.finishedOn);
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader module="projects" />
        <Link href="/projects/new" className={`mt-3 ${buttonVariants({ variant: "primary", size: "sm" })}`}><Plus className="size-4" />New</Link>
      </div>
      <div className="mt-4 space-y-3">
        {going.map((p) => <Card key={p.id} className="py-3"><ProjectLine project={p} today={today} /></Card>)}
        {going.length ? null : <Card><EmptyState message={finished.length ? "Nothing on the go." : "Something bigger than one task? Give it a project, and put its tasks, goals and notes in one place."} action={<Link href="/projects/new" className={buttonVariants({ variant: "primary" })}>Start a project</Link>} /></Card>}
        {finished.length ? (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">{finished.length} finished</summary>
            <Card><ul className="space-y-2">{finished.map((p) => <li key={p.id}><ProjectLine project={p} today={today} /></li>)}</ul></Card>
          </details>
        ) : null}
      </div>
    </div>
  );
}
