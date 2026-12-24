"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMuscles } from "@/components/fitness/use-muscles";
import { useAct } from "@/components/ui/use-act";
import { useDraft } from "@/components/ui/use-draft";
import { NEW_LINE, parseRoutine, routineText, type RoutineLine } from "@/lib/fitness/routine-text";

export function useRoutineForm(routine?: { id: string; name: string; text: string }) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const { id, values, setValues, restored, clear, discard } = useDraft<{ name: string; lines: RoutineLine[] }>(
    `routine:${routine?.id ?? "new"}`, { name: routine?.name ?? "", lines: routine?.text ? parseRoutine(routine.text) : [NEW_LINE] }, routine?.id);
  const [missing, setMissing] = useState(false);
  const setLines = (change: (lines: RoutineLine[]) => RoutineLine[]) => setValues((v) => ({ ...v, lines: change(v.lines) }));

  function save(event: React.FormEvent) {
    event.preventDefault();
    const notes = routineText(values.lines.map((l) => (l.sets === 0 ? { ...l, sets: 1 } : l)));
    setMissing(!notes);
    if (!notes) return;
    void act(routine ? `/api/fitness/routines/${id}` : "/api/fitness/routines", routine ? "PATCH" : "POST", { ...(routine ? {} : { id }), name: values.name, notes }, () => { clear(); router.push("/fitness"); });
  }

  return {
    muscles: useMuscles(routineText(values.lines)),
    values, restored, discard, pending, save,
    error: missing ? "Add at least one exercise" : error,
    setName: (name: string) => setValues((v) => ({ ...v, name })),
    edit: (at: number, patch: Partial<RoutineLine>) => setLines((lines) => lines.map((l, i) => (i === at ? { ...l, ...patch } : l))),
    add: () => setLines((all) => [...all, NEW_LINE]),
    remove: (at: number) => setLines((all) => all.filter((_, n) => n !== at)),
    moveUp: (at: number) => setLines((all) => all.map((x, n) => (n === at - 1 ? all[at] : n === at ? all[at - 1] : x))),
  };
}
