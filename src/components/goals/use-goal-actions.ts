"use client";

import { useAct } from "@/components/ui/use-act";

export function useGoalActions(id: string) {
  const { act, error, pending } = useAct();
  return {
    error, pending,
    setStatus: (status: string) => void act(`/api/goals/${id}`, "PATCH", { status }),
    remove: () => void act(`/api/goals/${id}`, "DELETE"),
  };
}
