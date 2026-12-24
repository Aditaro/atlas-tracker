"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { STUDY_METHODS, type StudyMethod } from "@/lib/study-timer";

type PresetValues = {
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

const inputClass = "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent";

export function PresetForm({ initial }: { initial?: PresetValues }) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const [values, setValues] = useState(initial ?? DEFAULT);
  const [flow, setFlow] = useState(values.focusSeconds === null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const min = (seconds: number | null) => seconds === null ? "" : String(seconds / 60);
  const numberOrNull = (value: string) => value === "" ? null : Math.round(Number(value) * 60);

  function set<K extends keyof PresetValues>(key: K, value: PresetValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true); setError(null);
    const payload = flow
      ? { ...values, focusSeconds: null, shortBreakSeconds: null, longBreakSeconds: null, cyclesBeforeLongBreak: null, plannedFocusBlocks: null }
      : values;
    const response = await fetch(editing ? `/api/study/presets/${values.id}` : "/api/study/presets", {
      method: editing ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    }).catch(() => null);
    if (response?.ok) { router.push("/study"); router.refresh(); return; }
    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "That timer preset did not save."); setPending(false);
  }

  return <form onSubmit={submit} className="mt-4 space-y-4">
    <Card className="space-y-4">
      <label className="block text-sm text-text-secondary">Name
        <input value={values.name} onChange={(e) => set("name", e.target.value)} required maxLength={80} autoFocus className={inputClass} placeholder="Exam rehearsal" />
      </label>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={flow} onChange={(e) => { const next = e.target.checked; setFlow(next); if (!next && values.focusSeconds === null) setValues((current) => ({ ...current, focusSeconds: 50 * 60, shortBreakSeconds: 10 * 60, plannedFocusBlocks: 3 })); }} className="size-4 accent-accent" /> Open-ended Flow session</label>
    </Card>

    {!flow ? <Card className="space-y-4">
      <p className="text-sm text-text-secondary">Timing</p>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Focus minutes" value={min(values.focusSeconds)} onChange={(value) => set("focusSeconds", numberOrNull(value))} min={1} required />
        <NumberField label="Cycles" value={values.plannedFocusBlocks?.toString() ?? ""} onChange={(value) => set("plannedFocusBlocks", value === "" ? null : Number(value))} min={1} max={96} required />
        <NumberField label="Short break" value={min(values.shortBreakSeconds)} onChange={(value) => set("shortBreakSeconds", numberOrNull(value))} min={1} />
        <NumberField label="Long break" value={min(values.longBreakSeconds)} onChange={(value) => set("longBreakSeconds", numberOrNull(value))} min={1} />
        {values.longBreakSeconds !== null ? <NumberField label="Long break after cycles" value={values.cyclesBeforeLongBreak?.toString() ?? ""} onChange={(value) => set("cyclesBeforeLongBreak", value === "" ? null : Number(value))} min={2} max={96} required /> : null}
      </div>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={values.longBreakSeconds !== null} onChange={(e) => { const on = e.target.checked; set("longBreakSeconds", on ? 20 * 60 : null); set("cyclesBeforeLongBreak", on ? 3 : null); }} className="size-4 accent-accent" /> Use a long break</label>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={values.breakReminder} onChange={(e) => set("breakReminder", e.target.checked)} className="size-4 accent-accent" /> Remind me when a break starts</label>
    </Card> : null}

    <Card className="space-y-4">
      <label className="block text-sm text-text-secondary">Default learning method
        <select value={values.defaultMethod ?? ""} onChange={(e) => set("defaultMethod", e.target.value ? e.target.value as StudyMethod : null)} className={inputClass}>
          <option value="">Choose each session</option>{STUDY_METHODS.map((method) => <option value={method} key={method}>{method}</option>)}
        </select>
      </label>
      <label className="block text-sm text-text-secondary">Timer look
        <select value={values.theme} onChange={(e) => set("theme", e.target.value as PresetValues["theme"])} className={inputClass}>
          <option value="timelapse">Timelapse</option><option value="minimal">Minimal</option><option value="high_contrast">High contrast</option>
        </select>
      </label>
    </Card>
    {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
    <Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Saving…" : editing ? "Save preset" : "Create preset"}</Button>
  </form>;
}

function NumberField({ label, value, onChange, min, max, required }: { label: string; value: string; onChange: (value: string) => void; min: number; max?: number; required?: boolean }) {
  return <label className="block text-sm text-text-secondary">{label}<input type="number" value={value} onChange={(e) => onChange(e.target.value)} min={min} max={max} required={required} className={inputClass} /></label>;
}
