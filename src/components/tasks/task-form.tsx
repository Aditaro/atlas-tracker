"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { newId } from "@/lib/ids";
import type { ProjectRow } from "@/lib/queries/tasks";
import { PRIORITIES, type Priority } from "@/lib/tasks/grouping";
import {
  PRIORITY_LABELS,
  REPEAT_PRESETS,
  repeatKeyFor,
  type RepeatKey,
} from "@/lib/tasks/shared";

/**
 * One form for adding and editing a task.
 *
 * One date, not two. A list that asks for both a deadline and a do-day on
 * every task is a list where both fields end up wrong; "when will I do this"
 * is the question that makes a task list work.
 */

export type TaskFormValues = {
  id?: string;
  title: string;
  notes: string;
  scheduledFor: string;
  priority: Priority;
  projectId: string | null;
  repeat: RepeatKey;
};

export function TaskForm({
  projects,
  today,
  initial,
}: {
  projects: ProjectRow[];
  today: string;
  initial?: Partial<TaskFormValues> & { recurrenceRule?: string | null };
}) {
  const router = useRouter();
  const editing = Boolean(initial?.id);

  const [values, setValues] = useState<TaskFormValues>({
    title: initial?.title ?? "",
    notes: initial?.notes ?? "",
    scheduledFor: initial?.scheduledFor ?? "",
    priority: initial?.priority ?? "none",
    projectId: initial?.projectId ?? null,
    repeat: initial?.repeat ?? repeatKeyFor(initial?.recurrenceRule),
  });
  const [id] = useState(() => initial?.id ?? newId());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof TaskFormValues>(
    key: K,
    value: TaskFormValues[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  const rule =
    REPEAT_PRESETS.find((preset) => preset.key === values.repeat)?.rule ?? null;
  // A repeat has nothing to repeat from without a day, so the form says so
  // here rather than letting the server refuse it after you press save.
  const repeatNeedsDate = Boolean(rule) && values.scheduledFor === "";

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (repeatNeedsDate) {
      setError("Pick a day for it to repeat from");
      return;
    }

    setPending(true);
    setError(null);

    const response = await fetch(editing ? `/api/tasks/${id}` : "/api/tasks", {
      method: editing ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id,
        title: values.title,
        notes: values.notes.trim() || null,
        scheduledFor: values.scheduledFor || null,
        priority: values.priority,
        projectId: values.projectId,
        recurrenceRule: rule,
      }),
    }).catch(() => null);

    if (response?.ok) {
      router.push("/tasks");
      router.refresh();
      return;
    }

    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <Card className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">Task</span>
          <input
            autoFocus={!editing}
            required
            value={values.title}
            onChange={(event) => set("title", event.target.value)}
            placeholder="Renew the passport"
            className={INPUT}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-text-secondary">
              When <span className="text-text-muted">optional</span>
            </span>
            <input
              type="date"
              value={values.scheduledFor}
              onChange={(event) => set("scheduledFor", event.target.value)}
              data-numeric
              className={INPUT}
            />
          </label>
          <div className="flex items-end gap-1.5">
            <Button
              type="button"
              size="md"
              className="flex-1"
              onClick={() => set("scheduledFor", today)}
            >
              Today
            </Button>
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm text-text-secondary">Repeats</legend>
          <div className="flex flex-wrap gap-1.5">
            {REPEAT_PRESETS.map((preset) => (
              <Chip
                key={preset.key}
                label={preset.label}
                selected={values.repeat === preset.key}
                onClick={() => set("repeat", preset.key)}
              />
            ))}
          </div>
          {repeatNeedsDate ? (
            <p className="mt-2 text-xs text-warn">
              Pick a day for it to repeat from.
            </p>
          ) : rule ? (
            <p className="mt-2 text-xs text-text-muted">
              The next one appears when you tick this off — the list never fills
              with a year of future copies.
            </p>
          ) : null}
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-sm text-text-secondary">Priority</legend>
          <div className="flex flex-wrap gap-1.5">
            {PRIORITIES.map((priority) => (
              <Chip
                key={priority}
                label={PRIORITY_LABELS[priority]}
                selected={values.priority === priority}
                onClick={() => set("priority", priority)}
              />
            ))}
          </div>
        </fieldset>

        {projects.length > 0 ? (
          <label className="block">
            <span className="mb-1 block text-sm text-text-secondary">
              Project
            </span>
            <select
              value={values.projectId ?? ""}
              onChange={(event) => set("projectId", event.target.value || null)}
              className={INPUT}
            >
              <option value="">None</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            Notes <span className="text-text-muted">optional</span>
          </span>
          <textarea
            rows={3}
            value={values.notes}
            onChange={(event) => set("notes", event.target.value)}
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
        </label>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={pending}
        >
          {pending ? "Saving…" : editing ? "Save changes" : "Add it"}
        </Button>
        <Button type="button" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const INPUT =
  "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none";

function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        selected
          ? "h-11 rounded-lg border border-border-strong bg-surface-3 px-3 text-sm font-medium"
          : "h-11 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text-secondary hover:text-text"
      }
    >
      {label}
    </button>
  );
}
