import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { ProjectLine } from "@/components/projects/project-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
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
      <ModuleHeader module="projects" actions={<Link href="/projects/new" className={buttonVariants({ variant: "primary", size: "sm" })}><Plus className="size-4" />New</Link>} />
      {going.length ? <Card className="cut-card mt-3 px-5 py-2"><ProjectLine project={going[0]} today={today} lead /></Card>
        : <EmptyState icon={FolderKanban} family="tasks" message={finished.length ? "Nothing on the go." : "Something bigger than one task? Give it a project, and put its tasks, goals and notes in one place."} action={<Link href="/projects/new" className={buttonVariants({ variant: "primary" })}>Start a project</Link>} />}
      <div className="panels mt-4 space-y-4">
        {going.length > 1 ? (
          <section>
            <CardHeader title="Also on the go" />
            <Rows className="-my-1">{going.slice(1).map((p) => <li key={p.id}><ProjectLine project={p} today={today} /></li>)}</Rows>
          </section>
        ) : null}
        {finished.length ? (
          <section>
            <details className="-my-2">
              <summary className="min-h-11 cursor-pointer py-3 text-[0.9375rem] text-text-secondary">{finished.length} finished</summary>
              <Rows>{finished.map((p) => <li key={p.id}><ProjectLine project={p} today={today} /></li>)}</Rows>
            </details>
          </section>
        ) : null}
      </div>
    </div>
  );
}
