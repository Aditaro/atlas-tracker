"use client";

import { useStartSession } from "@/components/study/use-start-session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { STUDY_METHODS, type StudyMethod } from "@/lib/study-timer";
import type { StudyPreset } from "@/lib/queries/study";
import { FormError } from "@/components/ui/form";

export function StartStudySession({ presets }: { presets: StudyPreset[] }) {
  const { presetId, choosePreset, preset, label, setLabel, notes, setNotes, minutes, setMinutes, flow, setFlow, method, setMethod, pending, error, start } = useStartSession(presets);

  return <form onSubmit={start} className="mt-4 space-y-4"><Card className="space-y-3">
    <label className="block text-sm text-text-secondary">Timer mode<select value={presetId} onChange={(e) => choosePreset(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm"><option value="custom">Custom session</option>{presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select></label>
    {preset ? <p className="text-xs text-text-muted">{preset.focusSeconds === null ? "Open-ended Flow session" : `${Math.round(preset.focusSeconds / 60)} min focus${preset.shortBreakSeconds ? ` · ${Math.round(preset.shortBreakSeconds / 60)} min break` : ""} · ${preset.plannedFocusBlocks} cycle${preset.plannedFocusBlocks === 1 ? "" : "s"}`}</p> : <div className="grid grid-cols-[1fr_auto] items-end gap-3"><label className="block text-sm text-text-secondary">Duration (minutes)<input type="number" min={1} max={720} disabled={flow} value={minutes} onChange={(e) => setMinutes(e.target.value)} required={!flow} placeholder="Choose a duration" className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm disabled:opacity-50" /></label><label className="mb-3 flex items-center gap-2 text-sm text-text-secondary"><input type="checkbox" checked={flow} onChange={(e) => setFlow(e.target.checked)} className="size-4" />Flow</label></div>}
    <label className="block text-sm text-text-secondary">Session label<input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={240} autoFocus placeholder="Discrete maths — problem set 3" className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm" /></label>
    <label className="block text-sm text-text-secondary">Notes <span className="text-text-muted">(optional)</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1_000} rows={3} placeholder="Chapter, questions, materials, or what you want to remember." className="mt-1 w-full resize-y rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm" /></label>
    <label className="block text-sm text-text-secondary">Learning method<select value={method} onChange={(e) => setMethod(e.target.value as StudyMethod | "")} className="mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm"><option value="">Not specified</option>{STUDY_METHODS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
  </Card><FormError error={error} /><Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Starting…" : "Start focus session"}</Button></form>;
}
