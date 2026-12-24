"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Repeat } from "lucide-react";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { shortDate } from "@/lib/dates";
import { bucketTasks, lateness } from "@/lib/tasks/grouping";
import type { TaskRow } from "@/lib/queries/tasks";

/**
 * The list, grouped into what's late, what's today, and what's coming.
 *
 * Ticking is optimistic: the row strikes through the instant you tap, before
 * the request lands. A checkbox that waits on a round trip is a checkbox you
 * tap twice — and on a repeating task, tapping twice used to be how you got
 * two copies of next week.
 */
export function TaskList({
  tasks,
  today,
}: {
  tasks: TaskRow[];
  today: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  /** Ids the server hasn't confirmed yet, so the row can lead the response. */
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);

  async function complete(id: string) {
    setTicked((current) => new Set(current).add(id));
    setFailed(null);

    const response = await fetch(`/api/tasks/${id}/complete`, {
      method: "POST",
    }).catch(() => null);

    if (!response?.ok) {
      // Put it back. A task that looks done and isn't is the worst outcome
      // here — you stop thinking about it.
      setTicked((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      setFailed("That didn't save. Check your connection.");
      return;
    }

    startTransition(() => router.refresh());
  }

  const open = tasks.filter((task) => !ticked.has(task.id));
  const buckets = bucketTasks(open, today);

  if (tasks.length === 0) {
    return (
      <Card className="mt-4">
        <EmptyState
          message="Nothing on the list. Add the one thing you keep meaning to do."
          action={
            <Link
              href="/tasks/new"
              className={buttonVariants({ variant: "primary" })}
            >
              Add a task
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      {failed ? (
        <p role="alert" className="text-sm text-critical">
          {failed}
        </p>
      ) : null}

      {buckets.length === 0 ? (
        <Card>
          <EmptyState message="That's the lot. Nothing left open." />
        </Card>
      ) : null}

      {buckets.map((bucket) => (
        <Card key={bucket.key}>
          <CardHeader
            title={bucket.label}
            accent="tasks"
            action={
              <span data-numeric className="text-xs text-text-muted">
                {bucket.tasks.length}
              </span>
            }
          />
          <ul className="divide-y divide-border">
            {bucket.tasks.map((task) => {
              const late = lateness(task.scheduledFor, today);
              return (
                <li key={task.id} className="flex items-center gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => complete(task.id)}
                    aria-label={`Mark "${task.title}" done`}
                    className="relative grid size-6 shrink-0 place-items-center rounded-full border border-border-strong text-transparent after:absolute after:-inset-2.5 hover:border-[var(--f-tasks)] hover:text-[var(--f-tasks)]"
                  >
                    <Check className="size-3.5" />
                  </button>
                  <Link href={`/tasks/${task.id}`} className="min-w-0 flex-1 py-1">
                    <span className="block truncate text-sm">{task.title}</span>
                    <span className="flex items-center gap-1.5 text-xs text-text-muted">
                      {task.projectName ? (
                        <span className="truncate">{task.projectName}</span>
                      ) : null}
                      {/*
                        Inside "Late" the date is the point, so it is shown.
                        Inside "Today" it would just repeat the heading.
                      */}
                      {bucket.key === "overdue" && late ? (
                        <span className="truncate">{late}</span>
                      ) : null}
                      {bucket.key === "this_week" || bucket.key === "later" ? (
                        <span data-numeric className="truncate">
                          {task.scheduledFor
                            ? shortDate(task.scheduledFor, { relativeTo: today })
                            : ""}
                        </span>
                      ) : null}
                      {task.repeatLabel ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Repeat className="size-3" aria-hidden />
                          {task.repeatLabel}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                  {/*
                    Urgent only. Marking "high" too put a flag on most rows,
                    and a flag on most rows is not a flag — priority already
                    decides the order within each group, which is the part
                    that actually changes what you do first.
                  */}
                  {task.priority === "urgent" ? (
                    <span
                      aria-label="Urgent"
                      className="shrink-0 text-sm font-bold text-[var(--f-tasks)]"
                    >
                      !
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}
