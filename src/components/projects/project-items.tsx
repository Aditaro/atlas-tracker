"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useAddExisting, useNewTask } from "@/components/projects/use-projects";
import { useTaskList } from "@/components/tasks/use-task-list";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { shortDate } from "@/lib/dates";
import type { TaskRow } from "@/lib/queries/tasks";

const DONE_SHOWN = 5;

/** What's left, ready to tick, then what's done. A task's own page has its day, its notes and the way out. */
export function ProjectTasks({ open, done, today }: { open: TaskRow[]; done: TaskRow[]; today: string }) {
  const { buckets, failed, complete } = useTaskList(open, today);
  const finished = (task: TaskRow) => (
    <li key={task.id}>
      <Link href={`/tasks/${task.id}?from=project`} className="flex min-h-11 items-center gap-3 py-2 text-sm text-text-muted">
        <Check className="mx-1 size-4 shrink-0 text-tasks" aria-label="Done" /><span className="truncate line-through">{task.title}</span>
      </Link>
    </li>
  );
  return (
    <>
      <FormError error={failed} />
      <ul className="divide-y divide-border">
        {buckets.flatMap((bucket) => bucket.tasks).map((task) => (
          <li key={task.id} className="flex items-center gap-3 py-2">
            <button type="button" onClick={() => complete(task.id)} aria-label={`Mark "${task.title}" done`} className="relative grid size-6 shrink-0 place-items-center rounded-full border border-border-strong text-transparent after:absolute after:-inset-2.5 hover:border-tasks hover:text-tasks"><Check className="size-3.5" /></button>
            <Link href={`/tasks/${task.id}?from=project`} className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 text-sm">
              <span className="truncate">{task.title}</span>
              <span data-numeric className="shrink-0 text-xs text-text-muted">{[task.scheduledFor && shortDate(task.scheduledFor, { relativeTo: today }), task.repeatLabel].filter(Boolean).join(" · ")}</span>
            </Link>
          </li>
        ))}
        {done.slice(0, DONE_SHOWN).map(finished)}
      </ul>
      {done.length > DONE_SHOWN ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">{done.length - DONE_SHOWN} more done</summary><ul className="divide-y divide-border">{done.slice(DONE_SHOWN).map(finished)}</ul></details> : null}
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
