"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { HABIT_EXAMPLES, habitExample } from "@/lib/examples";
import { amountInName, type HabitFormValues } from "@/lib/habits-shared";
import { newId } from "@/lib/ids";

const BLANK: HabitFormValues = {
  name: "",
  kind: "build",
  breakMode: "quit",
  dailyCap: 3,
  schedule: { kind: "daily" },
  targetValue: 1,
  difficulty: "medium",
};

/**
 * The id is generated here and sent with the request, so a retry — or a
 * queued write replayed later — lands on the same row instead of creating a
 * second habit.
 */
export function useHabitForm({ initial, example }: { initial?: HabitFormValues; example?: string }) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const fromExample = editing ? undefined : habitExample(example);

  const [values, setValues] = useState<HabitFormValues>(
    initial ?? { ...BLANK, ...fromExample?.values },
  );
  // Held in state so a retry after a failure reuses the same id.
  const [id] = useState(() => initial?.id ?? newId());
  const [measured, setMeasured] = useState(
    Boolean(initial?.unit ?? fromExample?.values.unit),
  );
  const suggestion = !measured && values.kind === "build" ? amountInName(values.name) : null;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof HabitFormValues>(
    key: K,
    value: HabitFormValues[K],
  ) => setValues((v) => ({ ...v, [key]: value }));

  function applyExample(key: string) {
    const picked = HABIT_EXAMPLES[key];
    setValues({ ...BLANK, ...picked.values });
    setMeasured(Boolean(picked.values.unit));
  }

  /** Track the amount the name already mentions, such as "Read 10 pages". */
  function acceptSuggestion() {
    if (!suggestion) return;
    setMeasured(true);
    setValues((v) => ({ ...v, targetValue: suggestion.value, unit: suggestion.unit }));
  }

  function toggleWeekday(day: number) {
    const weekdays = values.schedule.kind === "weekdays" ? values.schedule.weekdays : [];
    const next = weekdays.includes(day)
      ? weekdays.filter((d) => d !== day)
      : [...weekdays, day];
    // At least one day, or the habit is never scheduled and
    // every streak silently reads zero.
    if (next.length === 0) return;
    set("schedule", { kind: "weekdays", weekdays: next });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const r = await jsonRequest(editing ? `/api/habits/${id}` : "/api/habits", editing ? "PATCH" : "POST", {
      ...values,
      id,
      unit: values.kind === "build" && measured ? values.unit || null : null,
      targetValue: values.kind === "build" && measured ? values.targetValue : 1,
      breakMode: values.kind === "break" ? values.breakMode : null,
      dailyCap:
        values.kind === "break" && values.breakMode === "limit"
          ? values.dailyCap
          : null,
    });

    if (r.ok) {
      router.push(editing ? `/habits/${id}` : "/habits");
      router.refresh();
      return;
    }

    setError(r.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return {
    editing,
    startedFromExample: Boolean(fromExample),
    values, set, applyExample, toggleWeekday,
    measured, setMeasured, suggestion, acceptSuggestion,
    error, pending, onSubmit,
    cancel: () => router.back(),
  };
}
