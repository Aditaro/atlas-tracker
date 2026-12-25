"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { supportsCadence } from "@/lib/goal-cadence";
import type { GoalSourceOption } from "@/lib/goals-shared";
import { newId } from "@/lib/ids";

/** "All tasks" and "all workouts" share an id, so a source is picked by type and id together. */
export const keyOf = (source: GoalSourceOption) => `${source.type}:${source.id}`;

export function useGoalForm({ sources, today, notes, project }: { sources: GoalSourceOption[]; today: string; notes: boolean; project?: string }) {
  const router = useRouter();
  const [id] = useState(newId);
  // Nothing to count from yet, so notes are the way in.
  const [byNotes, setByNotes] = useState(notes || sources.length === 0);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(project ?? "");
  const [description, setDescription] = useState("");
  const [targetValue, setTargetValue] = useState("");
  const [unit, setUnit] = useState("");
  const [startsOn, setStartsOn] = useState(today);
  const [dueOn, setDueOn] = useState("");
  const [sourceKey, setSourceKey] = useState(sources[0] ? keyOf(sources[0]) : "");
  const selected = useMemo(() => sources.find((source) => keyOf(source) === sourceKey) ?? null, [sources, sourceKey]);
  const [direction, setDirection] = useState<"increase" | "decrease">(selected?.direction ?? "increase");
  const [aggregation, setAggregation] = useState(selected?.aggregations[0] ?? "count");
  const [cadence, setCadence] = useState<"" | "weekly" | "monthly">("");
  const [cadenceTarget, setCadenceTarget] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cadenceAvailable = selected ? supportsCadence(selected.type, aggregation) : false;
  // Other habits can be added into the same total, but only for counted/summed habits.
  const combinable = cadenceAvailable && selected?.type === "habit" ? sources.filter((source) => source.type === "habit" && source.id !== selected.id) : [];

  function chooseSource(nextKey: string) {
    const source = sources.find((item) => keyOf(item) === nextKey);
    setSourceKey(nextKey);
    setExtras([]);
    if (source) {
      setAggregation(source.aggregations[0]);
      setDirection(source.direction);
      if (!unit) setUnit(source.unit ?? "");
    }
  }

  function chooseAggregation(next: typeof aggregation) {
    setAggregation(next);
    if (selected?.type === "hobby") setUnit(next === "count" ? "sessions" : "hours");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!byNotes && !selected) return;
    setPending(true);
    setError(null);
    const r = await jsonRequest("/api/goals", "POST", byNotes || !selected ? { id, projectId: projectId || null, track: "notes", title, description: description || null, startsOn, dueOn: dueOn || null } : {
      id, projectId: projectId || null, title, description: description || null, targetValue: Number(targetValue), unit: unit || null,
      startsOn, dueOn: dueOn || null, direction, sourceType: selected.type, sourceId: selected.id, aggregation,
      cadence: cadenceAvailable && cadence ? cadence : null,
      cadenceTarget: cadenceAvailable && cadence ? Number(cadenceTarget) : null,
      extraSourceIds: cadenceAvailable ? extras.filter((extra) => combinable.some((c) => c.id === extra)) : [],
    });
    if (r.ok) {
      router.push(project ? `/projects/${project}` : "/goals");
      router.refresh();
      return;
    }
    setError(r.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return {
    byNotes, setByNotes, title, setTitle, projectId, setProjectId, description, setDescription, targetValue, setTargetValue, unit, setUnit,
    startsOn, setStartsOn, dueOn, setDueOn, sourceKey, selected, chooseSource, direction, setDirection,
    aggregation, chooseAggregation, cadenceAvailable, cadence, setCadence, cadenceTarget, setCadenceTarget,
    combinable, extras,
    toggleExtra: (sourceId: string, on: boolean) => setExtras((current) => on ? [...current, sourceId] : current.filter((x) => x !== sourceId)),
    pending, error, submit,
  };
}
