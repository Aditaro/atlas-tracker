import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Meter, Rows } from "@/components/ui/rows";
import { shortDate, type DateString } from "@/lib/dates";
import { deadline } from "@/lib/projects";
import type { ProjectSummary } from "@/lib/queries/projects";

export function ProjectBar({ project }: { project: Pick<ProjectSummary, "name" | "progress"> }) {
  const { done, total } = project.progress;
  return total ? <div className="mt-2"><Meter filled={done} of={total} label={`${project.name} progress`} className="bg-tasks" /></div> : null;
}

export const howMany = ({ done, total }: ProjectSummary["progress"]) => (total ? `${done} of ${total} done` : "Nothing in it yet");

/** One project at a glance: how far, and the next thing to do. `lead` is the one the page opens with. */
export function ProjectLine({ project, today, lead }: { project: ProjectSummary; today: DateString; lead?: boolean }) {
  const next = project.open[0];
  const about = project.finishedOn ? `Finished ${shortDate(project.finishedOn, { relativeTo: today })}`
    : next ? `Next: ${next.title}` : project.lastNote ? `Last note ${shortDate(project.lastNote.date, { relativeTo: today })}` : null;
  const due = project.dueOn && !project.finishedOn ? deadline(project.dueOn, today) : null;
  return (
    <Link href={`/projects/${project.id}`} className="press block py-3">
      <span className="flex items-baseline justify-between gap-3">
        <span className={`truncate ${lead ? "font-display text-2xl font-bold" : "text-[0.9375rem] font-semibold"}`}>{project.name}</span>
        <span data-numeric className="shrink-0 text-[0.8125rem] text-text-secondary">{howMany(project.progress)}</span>
      </span>
      <ProjectBar project={project} />
      {about ? <span className={`mt-2 block truncate ${lead ? "text-[0.9375rem]" : "text-[0.8125rem] text-text-secondary"}`}>{about}</span> : null}
      {due ? <span data-numeric className="block text-[0.8125rem] text-text-muted">{due}</span> : null}
    </Link>
  );
}

const SHOWN = 3;

/** On Home: what you are in the middle of. Finished ones, and an empty list, stay out of the way. */
export function TodayProjects({ projects, today }: { projects: ProjectSummary[]; today: DateString }) {
  const going = projects.filter((p) => !p.finishedOn);
  if (!going.length) return null;
  return (
    <Card>
      <CardHeader title="Projects" icon={FolderKanban} accent="tasks" action={<Link href="/projects" className="tap text-xs text-accent hover:underline">Open</Link>} />
      <Rows className="-my-1">{going.slice(0, SHOWN).map((p) => <li key={p.id}><ProjectLine project={p} today={today} /></li>)}</Rows>
      {going.length > SHOWN ? <Link href="/projects" className="mt-1 -mb-2 flex min-h-11 items-center text-xs text-accent hover:underline">{going.length - SHOWN} more</Link> : null}
    </Card>
  );
}
