"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { StudyPreset } from "@/lib/queries/study";
import { buildTimerPlan, type StudyMethod } from "@/lib/study-timer";

export function useStartSession(presets: StudyPreset[]) {
  const router = useRouter();
  // A new session starts intentionally blank. Existing saved modes remain
  // available, but no legacy 25-minute rhythm is silently selected.
  const [presetId, setPresetId] = useState("custom");
  const preset = presets.find((item) => item.id === presetId);
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [minutes, setMinutes] = useState("");
  const [flow, setFlow] = useState(false);
  const [method, setMethod] = useState<StudyMethod | "">(preset?.defaultMethod ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedShape = preset ?? {
    focusSeconds: flow ? null : Math.round(Number(minutes) * 60),
    shortBreakSeconds: null, longBreakSeconds: null,
    cyclesBeforeLongBreak: null, plannedFocusBlocks: flow ? null : 1,
  };

  function choosePreset(id: string) {
    setPresetId(id);
    setMethod(presets.find((p) => p.id === id)?.defaultMethod ?? "");
  }

  async function start(event: React.FormEvent) {
    event.preventDefault();
    if (
      !preset &&
      !flow &&
      (!Number.isInteger(Number(minutes)) ||
        Number(minutes) < 1 ||
        Number(minutes) > 720)
    ) {
      setError("Choose a duration from 1 minute to 12 hours, or use Flow.");
      return;
    }
    setPending(true); setError(null);
    const { ok, body } = await jsonRequest("/api/study/sessions", "POST", { intention: label, notes: notes.trim() || null, method: method || null, presetId: preset?.id ?? null, plan: buildTimerPlan(selectedShape) }, false);
    if (ok && body?.id) { router.push(`/study/${body.id}`); router.refresh(); return; }
    setError(body?.error ?? "That study session did not start."); setPending(false);
  }

  return { presetId, choosePreset, preset, label, setLabel, notes, setNotes, minutes, setMinutes, flow, setFlow, method, setMethod, pending, error, start };
}
