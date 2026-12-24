"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { writeJson } from "@/lib/api-client";
import type { PlannedDay } from "@/lib/queries/fitness";

export type PlanChange =
  | { weekday: number; routineId: string | null }
  | { date: string; routineId: string | null; clear?: boolean };

export function useWeekPlan(initial: PlannedDay[]) {
  const router = useRouter();
  const [days, setDays] = useState(initial);
  /** Which day is open, and which question the section that opened it asks. */
  const [editing, setEditing] = useState<
    { day: PlannedDay; scope: "once" | "always" } | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: (payload: PlanChange) => writeJson<PlannedDay[]>("/api/fitness/plan", "PUT", payload, "Couldn't change the plan"),
    onSuccess: (next) => {
      setDays(next);
      setEditing(null);
      setError(null);
      router.refresh();
    },
    onError: (mutationError: Error) => setError(mutationError.message),
  });

  return {
    days, editing, error,
    pending: change.isPending,
    change: (payload: PlanChange) => change.mutate(payload),
    edit: (day: PlannedDay, scope: "once" | "always") => {
      setEditing({ day, scope });
      setError(null);
    },
    close: () => setEditing(null),
  };
}
