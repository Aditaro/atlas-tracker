"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buildTimerPlan, STUDY_METHODS, type StudyMethod } from "@/lib/study-timer";
import type { StudyPreset } from "@/lib/queries/study";

export function StartStudySession({ presets }: { presets: StudyPreset[] }) {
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
    const response = await fetch("/api/study/sessions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ intention: label, notes: notes.trim() || null, method: method || null, presetId: preset?.id ?? null, plan: buildTimerPlan(selectedShape) }) }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (response?.ok && body?.id) { router.push(`/study/${body.id}`); router.refresh(); return; }
    setError(body?.error ?? "That study session did not start."); setPending(false);
  }

  return <form onSubmit={start} className="mt-4 space-y-4"><Card className="space-y-3">
    <label className="block text-sm text-text-secondary">Timer mode<select value={presetId} onChange={(e) => { const id = e.target.value; setPresetId(id); setMethod(presets.find((p) => p.id === id)?.defaultMethod ?? ""); }} className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm"><option value="custom">Custom session</option>{presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select></label>
    {preset ? <p className="text-xs text-text-muted">{preset.focusSeconds === null ? "Open-ended Flow session" : `${Math.round(preset.focusSeconds / 60)} min focus${preset.shortBreakSeconds ? ` · ${Math.round(preset.shortBreakSeconds / 60)} min break` : ""} · ${preset.plannedFocusBlocks} cycle${preset.plannedFocusBlocks === 1 ? "" : "s"}`}</p> : <div className="grid grid-cols-[1fr_auto] items-end gap-3"><label className="block text-sm text-text-secondary">Duration (minutes)<input type="number" min={1} max={720} disabled={flow} value={minutes} onChange={(e) => setMinutes(e.target.value)} required={!flow} placeholder="Choose a duration" className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm disabled:opacity-50" /></label><label className="mb-3 flex items-center gap-2 text-sm text-text-secondary"><input type="checkbox" checked={flow} onChange={(e) => setFlow(e.target.checked)} className="size-4 accent-accent" />Flow</label></div>}
    <label className="block text-sm text-text-secondary">Session label<input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={240} autoFocus placeholder="Discrete maths — problem set 3" className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm" /></label>
    <label className="block text-sm text-text-secondary">Notes <span className="text-text-muted">(optional)</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1_000} rows={3} placeholder="Chapter, questions, materials, or what you want to remember." className="mt-1 w-full resize-y rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm" /></label>
    <label className="block text-sm text-text-secondary">Learning method<select value={method} onChange={(e) => setMethod(e.target.value as StudyMethod | "")} className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm"><option value="">Not specified</option>{STUDY_METHODS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
  </Card>{error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}<Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Starting…" : "Start focus session"}</Button></form>;
}
