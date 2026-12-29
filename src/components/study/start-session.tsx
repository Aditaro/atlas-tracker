"use client";

import { useStartSession } from "@/components/study/use-start-session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { presetShape } from "@/components/study/preset-shape";
import { STUDY_METHODS, type StudyMethod } from "@/lib/study-timer";
import type { StudyPreset } from "@/lib/queries/study";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

export function StartStudySession({ presets }: { presets: StudyPreset[] }) {
  const { presetId, choosePreset, preset, label, setLabel, notes, setNotes, minutes, setMinutes, flow, setFlow, method, setMethod, pending, error, start } = useStartSession(presets);

  return <form onSubmit={start} className="mt-3"><Card className="cut-card space-y-4 bg-mind/20 p-5">
    <label className="block text-sm text-text-secondary">Timer mode<select value={presetId} onChange={(e) => choosePreset(e.target.value)} className={INPUT_CLASS}><option value="custom">Custom session</option>{presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select></label>
    {preset ? <p className="text-center"><span data-numeric className="block font-display text-7xl leading-none font-bold">{preset.focusSeconds === null ? "Flow" : Math.round(preset.focusSeconds / 60)}</span><span className="mt-2 block text-sm text-text-secondary">{presetShape(preset)}</span></p> : <div className="space-y-2">
      <label className="flex flex-col-reverse items-center text-sm text-text-secondary">Duration (minutes)<input type="number" inputMode="numeric" min={1} max={720} disabled={flow} value={minutes} onChange={(e) => setMinutes(e.target.value)} required={!flow} placeholder="0" data-numeric className="h-20 w-full bg-transparent text-center font-display text-7xl font-bold text-text placeholder:opacity-40 disabled:opacity-40" /></label>
      <div className="segs">{[15, 25, 45, 60].map((n) => <button key={n} type="button" data-numeric aria-pressed={!flow && minutes === String(n)} aria-label={`${n} minutes`} onClick={() => { setFlow(false); setMinutes(String(n)); }}>{n}</button>)}<button type="button" aria-pressed={flow} onClick={() => setFlow(!flow)}>Flow</button></div>
      {flow ? <p className="text-center text-[0.8125rem] text-text-secondary">Open-ended: it counts up until you stop.</p> : null}
    </div>}
    <label className="block text-sm text-text-secondary">Session label<input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={240} placeholder="Discrete maths, problem set 3" className={INPUT_CLASS} /></label>
    <details><summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Add notes or a method</summary><div className="space-y-3 pt-1">
    <label className="block text-sm text-text-secondary">Notes <span className="text-text-muted">(optional)</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1_000} rows={3} placeholder="Chapter, questions, materials, or what you want to remember." className={`${INPUT_CLASS} h-auto resize-y py-2`} /></label>
    <label className="block text-sm text-text-secondary">Learning method<select value={method} onChange={(e) => setMethod(e.target.value as StudyMethod | "")} className={INPUT_CLASS}><option value="">Not specified</option>{STUDY_METHODS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
    </div></details>
    <FormError error={error} /><Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>{pending ? "Starting…" : "Start focus session"}</Button></Card></form>;
}
