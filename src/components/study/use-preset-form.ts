"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { StudyMethod } from "@/lib/study-timer";

export type PresetValues = {
  id?: string;
  name: string;
  focusSeconds: number | null;
  shortBreakSeconds: number | null;
  longBreakSeconds: number | null;
  cyclesBeforeLongBreak: number | null;
  plannedFocusBlocks: number | null;
  theme: "timelapse" | "minimal" | "high_contrast";
  defaultMethod: StudyMethod | null;
  breakReminder: boolean;
};

const DEFAULT: PresetValues = {
  name: "", focusSeconds: 60 * 60, shortBreakSeconds: null,
  longBreakSeconds: null, cyclesBeforeLongBreak: null, plannedFocusBlocks: 1,
  theme: "timelapse", defaultMethod: null, breakReminder: true,
};

export function usePresetForm(initial?: PresetValues) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const [values, setValues] = useState(initial ?? DEFAULT);
  const [flow, setFlow] = useState(values.focusSeconds === null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof PresetValues>(key: K, value: PresetValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }
  function chooseFlow(next: boolean) {
    setFlow(next);
    if (!next && values.focusSeconds === null) setValues((current) => ({ ...current, focusSeconds: 50 * 60, shortBreakSeconds: 10 * 60, plannedFocusBlocks: 3 }));
  }
  function chooseLongBreak(on: boolean) {
    set("longBreakSeconds", on ? 20 * 60 : null);
    set("cyclesBeforeLongBreak", on ? 3 : null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true); setError(null);
    const payload = flow
      ? { ...values, focusSeconds: null, shortBreakSeconds: null, longBreakSeconds: null, cyclesBeforeLongBreak: null, plannedFocusBlocks: null }
      : values;
    const response = await jsonRequest(editing ? `/api/study/presets/${values.id}` : "/api/study/presets", editing ? "PATCH" : "POST", payload);
    if (response.ok) { router.push("/study"); router.refresh(); return; }
    setError(response.body?.error ?? "That timer preset did not save."); setPending(false);
  }

  return { editing, values, set, flow, chooseFlow, chooseLongBreak, pending, error, submit };
}
