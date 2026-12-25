"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { Priority } from "@/lib/tasks/grouping";
import { REPEAT_PRESETS, repeatKeyFor, type RepeatKey } from "@/lib/tasks/shared";

export type TaskFormValues = {
  id?: string;
  title: string;
  notes: string;
  scheduledFor: string;
  priority: Priority;
  projectId: string | null;
  repeat: RepeatKey;
};

export type TaskFormInitial = Partial<TaskFormValues> & { recurrenceRule?: string | null };

export function useTaskForm(initial?: TaskFormInitial, goTo = "/tasks") {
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

    const r = await jsonRequest(editing ? `/api/tasks/${id}` : "/api/tasks", editing ? "PATCH" : "POST", {
      id,
      title: values.title,
      notes: values.notes.trim() || null,
      scheduledFor: values.scheduledFor || null,
      priority: values.priority,
      projectId: values.projectId,
      recurrenceRule: rule,
    });

    if (r.ok) {
      router.push(goTo);
      router.refresh();
      return;
    }

    setError(r.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { editing, values, set, repeats: Boolean(rule), repeatNeedsDate, error, pending, onSubmit, cancel: () => router.back() };
}
