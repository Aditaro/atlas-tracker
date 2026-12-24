"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";

export function useGoalActions(id: string) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function call(method: string, body?: unknown) {
    const r = await jsonRequest(`/api/goals/${id}`, method, body);
    if (r.ok) { setError(null); router.refresh(); } else setError("That didn't save. Try again.");
  }
  return {
    error,
    setStatus: (status: string) => void call("PATCH", { status }),
    remove: () => void call("DELETE"),
  };
}
