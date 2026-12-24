"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { GoalSummary } from "@/lib/queries/goals";

/** What went wrong in words, or null when it saved. */
async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  const r = await jsonRequest(url, method, body);
  return r.ok ? null : r.body?.error ?? "That didn't save. Check your connection.";
}

export function useCheckinForm(goal: GoalSummary) {
  const router = useRouter();
  const saved = goal.checkin;
  const [open, setOpen] = useState(false);
  const [confidence, setConfidence] = useState(saved?.confidence ?? 0);
  const [feeling, setFeeling] = useState(saved?.feeling ?? "");
  const [blockers, setBlockers] = useState(saved?.blockers ?? "");
  const [note, setNote] = useState(saved?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (confidence < 1) { setError("Pick how confident you feel."); return; }
    setPending(true);
    setError(null);
    const failure = await send(`/api/goals/${goal.id}/checkins`, "POST", {
      weekStart: goal.weekStart, confidence, feeling: feeling || null, blockers: blockers || null, note: note || null,
    });
    setPending(false);
    if (failure) { setError(failure); return; }
    setOpen(false);
    router.refresh();
  }

  return { open, setOpen, confidence, setConfidence, feeling, setFeeling, blockers, setBlockers, note, setNote, error, pending, submit };
}

export function useMilestones(goal: GoalSummary, today: string) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [dueOn, setDueOn] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const url = `/api/goals/${goal.id}/milestones`;

  async function run(path: string, method: string, body?: unknown) {
    setPending(true);
    setError(null);
    const failure = await send(path, method, body);
    setPending(false);
    if (failure) setError(failure); else router.refresh();
    return failure === null;
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (await run(url, "POST", { id: newId(), title, dueOn })) setTitle("");
  }

  return {
    title, setTitle, dueOn, setDueOn, error, pending, add,
    setDone: (id: string, done: boolean) => void run(`${url}/${id}`, "PATCH", { done }),
    remove: (id: string) => void run(`${url}/${id}`, "DELETE"),
  };
}
