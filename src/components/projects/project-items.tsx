"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useAddExisting, useNewTask } from "@/components/projects/use-projects";
import { Tick } from "@/components/tasks/tick";
import { useTaskList } from "@/components/tasks/use-task-list";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { Rows } from "@/components/ui/rows";
import { shortDate } from "@/lib/dates";
import type { TaskRow } from "@/lib/queries/tasks";

const DONE_SHOWN = 5;

/** What's left, ready to tick, then what's done. A task's own page has its day, its notes and the way out. */
export function ProjectTasks({ open, done, today }: { open: TaskRow[]; done: TaskRow[]; today: string }) {
  const { buckets, failed, complete } = useTaskList(open, today);
  const finished = (task: TaskRow) => (
    <li key={task.id}>
      <Link href={`/tasks/${task.id}?from=project`} className="flex min-h-11 items-center gap-3 py-2 text-[0.9375rem] text-text-muted">
        <Check className="mx-1 size-4 shrink-0 text-tasks" aria-label="Done" /><span className="truncate line-through">{task.title}</span>
      </Link>
    </li>
  );
  return (
    <>
      <FormError error={failed} />
      <Rows>
        {buckets.flatMap((bucket) => bucket.tasks).map((task) => (
          <li key={task.id} className="flex items-center gap-3">
            <Tick title={task.title} onTick={() => complete(task.id)} />
            <Link href={`/tasks/${task.id}?from=project`} className="press flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-[0.9375rem]">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{task.title}</span>{task.repeatLabel ? <span className="block truncate text-[0.8125rem] text-text-muted">{task.repeatLabel}</span> : null}</span>
              {task.scheduledFor ? <span data-numeric className="shrink-0 text-[0.8125rem] text-text-muted">{shortDate(task.scheduledFor, { relativeTo: today })}</span> : null}
            </Link>
          </li>
        ))}
        {done.slice(0, DONE_SHOWN).map(finished)}
      </Rows>
      {done.length > DONE_SHOWN ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">{done.length - DONE_SHOWN} more done</summary><Rows>{done.slice(DONE_SHOWN).map(finished)}</Rows></details> : null}
    </>
  );
}

export function NewTask({ projectId }: { projectId: string }) {
  const { title, setTitle, error, pending, submit } = useNewTask(projectId);
  return (
    <form onSubmit={submit} className="mt-2">
      <div className="flex items-end gap-2">
        <input aria-label="New task" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task" className={`${INPUT_CLASS} min-w-0 flex-1`} />
        <Button type="submit" disabled={pending || !title.trim()}>{pending ? "Adding…" : "Add"}</Button>
      </div>
      <FormError error={error} />
    </form>
  );
}

/** Pick one that isn't in any project yet. */
export function AddExisting({ projectId, kind, options }: { projectId: string; kind: "task" | "goal"; options: { id: string; title: string }[] }) {
  const { add, error, pending } = useAddExisting(projectId, kind);
  if (!options.length) return null;
  return (
    <>
      <select aria-label={`Add a ${kind} you already have`} value="" disabled={pending} onChange={(e) => add(e.target.value)} className={`${INPUT_CLASS} mt-2 text-text-secondary`}>
        <option value="">Add a {kind} you already have</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
      </select>
      <FormError error={error} />
    </>
  );
}
