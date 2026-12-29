import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { shortDate, type DateString } from "@/lib/dates";
import { deadline } from "@/lib/projects";
import type { ProjectSummary } from "@/lib/queries/projects";

export function ProjectBar({ project }: { project: Pick<ProjectSummary, "name" | "progress"> }) {
  const { pct } = project.progress;
  if (pct === null) return null;
  return (
    <span role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${project.name} progress`} className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-3">
      <span className="grow-in block h-full rounded-full bg-tasks" style={{ width: `${pct}%` }} />
    </span>
  );
}

export const howMany = ({ done, total }: ProjectSummary["progress"]) => (total ? `${done} of ${total} done` : "Nothing in it yet");

/** One project at a glance: how far, and the next thing to do. */
export function ProjectLine({ project, today }: { project: ProjectSummary; today: DateString }) {
  const next = project.open[0];
  const about = project.finishedOn ? `Finished ${shortDate(project.finishedOn, { relativeTo: today })}`
    : next ? `Next: ${next.title}` : project.lastNote ? `Last note ${shortDate(project.lastNote.date, { relativeTo: today })}` : null;
  const due = project.dueOn && !project.finishedOn ? deadline(project.dueOn, today) : null;
  return (
    <Link href={`/projects/${project.id}`} className="block rounded-lg py-1 hover:bg-surface-2">
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-sm font-medium">{project.name}</span>
        <span data-numeric className="shrink-0 text-xs text-text-muted">{howMany(project.progress)}</span>
      </span>
      <ProjectBar project={project} />
      {about || due ? <span className="mt-1.5 flex justify-between gap-2 text-xs text-text-muted"><span className="truncate">{about}</span><span data-numeric className="shrink-0">{due}</span></span> : null}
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
      <ul className="space-y-2">{going.slice(0, SHOWN).map((p) => <li key={p.id}><ProjectLine project={p} today={today} /></li>)}</ul>
      {going.length > SHOWN ? <Link href="/projects" className="mt-1 -mb-2 flex min-h-11 items-center text-xs text-accent hover:underline">{going.length - SHOWN} more</Link> : null}
    </Card>
  );
}
