import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckSquare, Flag, NotebookPen, Pencil } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { howMany, ProjectBar } from "@/components/projects/project-card";
import { AddExisting, NewTask, ProjectTasks } from "@/components/projects/project-items";
import { GoalLine } from "@/components/today/plan-card";
import { ActButton } from "@/components/ui/act-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { NoteBox, NoteLog } from "@/components/ui/note-log";
import { Rows } from "@/components/ui/rows";
import { requireUser } from "@/lib/auth";
import { shortDate } from "@/lib/dates";
import { isUuid } from "@/lib/ids";
import { deadline, goalReached } from "@/lib/projects";
import { getGoalSummaries } from "@/lib/queries/goals";
import { getProjectNotes, getProjectSummaries } from "@/lib/queries/projects";
import { getOpenTasks } from "@/lib/queries/tasks";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Project" };

const count = (done: number, total: number) => (total ? <span data-numeric className="text-[0.8125rem] text-text-muted">{done} of {total}</span> : undefined);

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const today = userToday(user.timezone);
  const goalsLoad = getGoalSummaries(user.id, today);
  const [[project], allGoals, openTasks] = await Promise.all([getProjectSummaries(user.id, goalsLoad, id), goalsLoad, getOpenTasks(user.id)]);
  if (!project) notFound();
  const notes = await getProjectNotes(id);

  const { progress, open, done, goals, finishedOn } = project, api = `/api/projects/${id}`;
  const reached = goals.filter(goalReached);
  const looseTasks = openTasks.filter((t) => !t.projectId).map(({ id, title }) => ({ id, title }));
  const looseGoals = allGoals.filter((g) => !g.projectId && (g.status === "active" || g.status === "paused")).map(({ id, title }) => ({ id, title }));
  const when = finishedOn ? `Finished ${shortDate(finishedOn, { relativeTo: today })}` : project.dueOn ? deadline(project.dueOn, today) : null;

  return (
    <div>
      <ModuleHeader module="projects" title={project.name} back={{ href: "/projects", label: "Projects" }} actions={<><Link href={`/projects/${id}/edit`} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Edit ${project.name}`}><Pencil className="size-[1.125rem]" /></Link><ActButton icon="delete" url={api} method="DELETE" goTo="/projects" ask={`Delete “${project.name}”? Its log goes too. Its tasks and goals stay.`} preview={project.description} aria-label={`Delete ${project.name}`}>Delete</ActButton></>} />
      {project.description ? <p className="mt-1 text-sm whitespace-pre-wrap text-text-secondary">{project.description}</p> : null}

      <Card className="cut-card mt-3 p-5">
        <p data-numeric className="font-display text-2xl font-bold">{howMany(progress)}</p>
        {when ? <p data-numeric className="mt-0.5 text-[0.9375rem] text-text-secondary">{when}</p> : null}
        <ProjectBar project={project} />
        {progress.pct === 100 && !finishedOn ? <p className="mt-3 text-[0.9375rem] text-text-secondary">Everything here is done. Call it finished?</p> : null}
        <div className="mt-4"><ActButton key={String(finishedOn)} url={api} method="PATCH" body={{ finished: !finishedOn }} variant={progress.pct === 100 && !finishedOn ? "primary" : "surface"}>{finishedOn ? "Open it again" : "Finish project"}</ActButton></div>
      </Card>

      <div className="panels mt-4 space-y-4">
        <section>
          <CardHeader title="Tasks" icon={CheckSquare} accent="tasks" action={count(done.length, open.length + done.length)} />
          <ProjectTasks open={open} done={done} today={today} />
          <NewTask projectId={id} />
          <AddExisting projectId={id} kind="task" options={looseTasks} />
        </section>

        <section>
          <CardHeader title="Goals" icon={Flag} action={count(reached.length, goals.length)} />
          <Rows>
            {goals.map((goal) => (
              <li key={goal.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1"><GoalLine goal={goal} today={today} /></div>
                <span className="shrink-0"><ActButton url={`${api}/items`} method="PUT" body={{ kind: "goal", id: goal.id, on: false }} aria-label={`Take ${goal.title} out of this project`}>Take out</ActButton></span>
              </li>
            ))}
          </Rows>
          <Link href={`/goals/new?project=${id}`} className={`${goals.length ? "mt-2 " : ""}${buttonVariants()}`}>New goal</Link>
          <AddExisting projectId={id} kind="goal" options={looseGoals} />
        </section>

        <section>
          <CardHeader title="Log" icon={NotebookPen} accent="tasks" />
          <NoteBox url={`${api}/notes`} title={project.name} today={today} placeholder="What did you do on it?" />
          <NoteLog url={`${api}/notes`} notes={notes.map((n) => ({ id: n.id, body: n.body, label: shortDate(n.date, { relativeTo: today }) }))} />
        </section>
      </div>
    </div>
  );
}
