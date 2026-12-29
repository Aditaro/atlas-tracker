"use client";

import Link from "next/link";
import { CheckSquare } from "lucide-react";
import { Tick } from "@/components/tasks/tick";
import { useTaskList } from "@/components/tasks/use-task-list";
import { buttonVariants } from "@/components/ui/button";
import { CardHeader, EmptyState } from "@/components/ui/card";
import { Rows } from "@/components/ui/rows";
import { shortDate } from "@/lib/dates";
import { lateness, type Bucket } from "@/lib/tasks/grouping";
import type { TaskRow } from "@/lib/queries/tasks";

/** More tasks without a day than this fold away: they aren't what you came to see. */
const LOOSE_SHOWN = 5;

/** The list, grouped into what's late, what's today, and what's coming. */
export function TaskList({ tasks, today }: { tasks: TaskRow[]; today: string }) {
  const { buckets, failed, complete } = useTaskList(tasks, today);

  if (tasks.length === 0) {
    return <EmptyState icon={CheckSquare} family="tasks" message="Nothing on the list. Add the one thing you keep meaning to do." action={<Link href="/tasks/new" className={buttonVariants({ variant: "primary" })}>Add a task</Link>} />;
  }

  const many = (key: string) => buckets.find((b) => b.key === key)?.tasks.length ?? 0, late = many("overdue"), now = many("today");
  const rows = (bucket: Bucket<TaskRow>) => <Rows>{bucket.tasks.map((task) => <Line key={task.id} task={task} bucket={bucket.key} today={today} onTick={() => complete(task.id)} />)}</Rows>;

  return (
    <div className="panels mt-3 space-y-4">
      {failed ? <p role="alert" className="text-sm text-critical">{failed}</p> : null}

      {buckets.length === 0 ? <EmptyState icon={CheckSquare} family="tasks" message="That's the lot. Nothing left open." />
        : <p className="font-display text-[1.75rem] leading-tight font-bold">{now ? `${now} to do today` : "Nothing due today"}{late ? <span className="block text-base font-medium text-text-secondary">{late} from before</span> : null}</p>}

      {buckets.map((bucket) => bucket.key === "someday" && bucket.tasks.length > LOOSE_SHOWN ? (
        <section key={bucket.key}><details className="-my-2">
          <summary className="flex min-h-11 cursor-pointer items-center"><h2 className="text-base font-semibold">{bucket.label}</h2><span data-numeric className="ml-2 text-[0.8125rem] text-text-muted">{bucket.tasks.length}</span></summary>
          {rows(bucket)}
        </details></section>
      ) : (
        <section key={bucket.key}>
          <CardHeader title={bucket.label} />
          {rows(bucket)}
        </section>
      ))}
    </div>
  );
}

function Line({ task, bucket, today, onTick }: { task: TaskRow; bucket: string; today: string; onTick: () => void }) {
  // Under "Late" or "Later" the day is the point. Under "Today" it would only repeat the heading.
  const when = bucket === "overdue" ? lateness(task.scheduledFor, today) : task.scheduledFor && (bucket === "this_week" || bucket === "later") ? shortDate(task.scheduledFor, { relativeTo: today }) : null;
  const detail = [task.projectName, task.repeatLabel].filter(Boolean).join(", ");
  return (
    <li className="flex items-center gap-3">
      <Tick title={task.title} onTick={onTick} />
      <Link href={`/tasks/${task.id}`} className="press flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-medium">{task.title}</span>
          {detail ? <span className="block truncate text-[0.8125rem] text-text-muted">{detail}</span> : null}
        </span>
        {/* Urgent only. A flag on most rows is not a flag, and priority already decides the order. */}
        {when || task.priority === "urgent" ? (
          <span className="shrink-0 text-right text-[0.8125rem] text-text-muted">
            {task.priority === "urgent" ? <span className="block font-semibold text-tasks">Urgent</span> : null}{when ? <span data-numeric className="block">{when}</span> : null}
          </span>
        ) : null}
      </Link>
    </li>
  );
}
