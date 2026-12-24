"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { aggregationsForGoalSource, type GoalSourceOption, type GoalSourceType } from "@/lib/goals-shared";
import { supportsCadence } from "@/lib/goal-cadence";
import { newId } from "@/lib/ids";

const sourceLabel: Record<GoalSourceType, string> = { habit: "Habit", metric_series: "Measure", account: "Account", task: "Tasks", workout: "Workouts", hobby: "Hobby or skill" };
/** "All tasks" and "all workouts" share an id, so a source is picked by type and id together. */
const keyOf = (source: GoalSourceOption) => `${source.type}:${source.id}`;
const aggregationLabel = { count: "Times completed", sum: "Total recorded", streak: "Current streak", latest: "Latest value", balance: "Current balance" } as const;

export function GoalForm({ sources, today, notes = false }: { sources: GoalSourceOption[]; today: string; notes?: boolean }) {
  const router = useRouter();
  const [id] = useState(newId);
  // Nothing to count from yet, so notes are the way in.
  const [byNotes, setByNotes] = useState(notes || sources.length === 0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetValue, setTargetValue] = useState("");
  const [unit, setUnit] = useState("");
  const [startsOn, setStartsOn] = useState(today);
  const [dueOn, setDueOn] = useState("");
  const [sourceKey, setSourceKey] = useState(sources[0] ? keyOf(sources[0]) : "");
  const selected = useMemo(() => sources.find((source) => keyOf(source) === sourceKey) ?? null, [sources, sourceKey]);
  const [direction, setDirection] = useState<"increase" | "decrease">(selected?.direction ?? "increase");
  const [aggregation, setAggregation] = useState(selected?.aggregations[0] ?? "count");
  const [cadence, setCadence] = useState<"" | "weekly" | "monthly">("");
  const [cadenceTarget, setCadenceTarget] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cadenceAvailable = selected ? supportsCadence(selected.type, aggregation) : false;
  // Other habits can be added into the same total, but only for counted/summed habits.
  const combinable = cadenceAvailable && selected?.type === "habit" ? sources.filter((source) => source.type === "habit" && source.id !== selected.id) : [];

  function chooseSource(nextKey: string) {
    const source = sources.find((item) => keyOf(item) === nextKey);
    setSourceKey(nextKey);
    setExtras([]);
    if (source) {
      setAggregation(source.aggregations[0]);
      setDirection(source.direction);
      if (!unit) setUnit(source.unit ?? "");
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!byNotes && !selected) return;
    setPending(true);
    setError(null);
    const response = await fetch("/api/goals", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(byNotes || !selected ? { id, track: "notes", title, description: description || null, startsOn, dueOn: dueOn || null } : {
        id, title, description: description || null, targetValue: Number(targetValue), unit: unit || null,
        startsOn, dueOn: dueOn || null, direction, sourceType: selected.type, sourceId: selected.id, aggregation,
        cadence: cadenceAvailable && cadence ? cadence : null,
        cadenceTarget: cadenceAvailable && cadence ? Number(cadenceTarget) : null,
        extraSourceIds: cadenceAvailable ? extras.filter((extra) => combinable.some((c) => c.id === extra)) : [],
      }),
    }).catch(() => null);
    if (response?.ok) {
      router.push("/goals");
      router.refresh();
      return;
    }
    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return <form onSubmit={submit} className="mt-4 space-y-4">
    <Card className="space-y-4">
      <fieldset><legend className="mb-1.5 text-sm text-text-secondary">How will you follow it?</legend>
        <div className="grid grid-cols-2 gap-2">{([[false, "With a number"], [true, "With notes"]] as const).map(([value, label]) => <button key={label} type="button" aria-pressed={byNotes === value} disabled={!value && !sources.length} onClick={() => setByNotes(value)} className={`press h-11 rounded-lg border text-sm disabled:opacity-50 ${byNotes === value ? "border-accent bg-accent/10" : "border-border bg-surface-2 text-text-secondary"}`}>{label}</button>)}</div>
        <p className="mt-2 text-xs text-text-muted">{byNotes ? "For things you can't count, like learning to dunk. Write down how it goes, and mark it achieved when you get there." : "Counted for you from a habit, hobby, measure or account you already log."}{!sources.length ? " Add a habit or a measure first to use a number." : ""}</p>
      </fieldset>
      <Field label="Goal" htmlFor="title"><input id="title" required autoFocus maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={byNotes ? "Learn to dunk" : "Read 40 times this month"} className={inputClass} /></Field>
      <Field label="Why it matters (optional)" htmlFor="description"><textarea id="description" rows={3} maxLength={2_000} value={description} onChange={(event) => setDescription(event.target.value)} className={inputClass} /></Field>
      {byNotes ? null : <div className="grid grid-cols-2 gap-3"><Field label="Target" htmlFor="target"><input id="target" type="number" min={0.0001} step="any" required value={targetValue} onChange={(event) => setTargetValue(event.target.value)} className={inputClass} /></Field><Field label="Unit (optional)" htmlFor="unit"><input id="unit" maxLength={32} value={unit} onChange={(event) => setUnit(event.target.value)} placeholder={selected?.unit ?? "times"} className={inputClass} /></Field></div>}
    </Card>
    {byNotes ? null : <><Card className="space-y-4">
      <div><h2 className="text-sm font-semibold">Track from</h2><p className="mt-1 text-xs text-text-muted">The current value is always recalculated from this source.</p></div>
      <Field label="Source" htmlFor="source"><select id="source" value={sourceKey} onChange={(event) => chooseSource(event.target.value)} className={inputClass}>{sources.map((source) => <option key={keyOf(source)} value={keyOf(source)}>{sourceLabel[source.type]} · {source.label}</option>)}</select></Field>
      {selected ? <Field label="Progress method" htmlFor="aggregation"><select id="aggregation" value={aggregation} onChange={(event) => setAggregation(event.target.value as typeof aggregation)} className={inputClass}>{aggregationsForGoalSource(selected.type).map((item) => <option key={item} value={item}>{aggregationLabel[item]}</option>)}</select></Field> : null}
      <fieldset><legend className="mb-1.5 text-sm text-text-secondary">Success means</legend><div className="flex flex-wrap gap-2">{(["increase", "decrease"] as const).map((value) => <button key={value} type="button" onClick={() => setDirection(value)} aria-pressed={direction === value} className={`h-11 rounded-lg border px-3 text-sm ${direction === value ? "border-accent bg-accent/10" : "border-border bg-surface-2 text-text-secondary"}`}>{value === "increase" ? "Reach at least the target" : "Get down to the target"}</button>)}</div></fieldset>
    </Card>
    {combinable.length > 0 ? <Card className="space-y-2">
      <div><h2 className="text-sm font-semibold">Also count (optional)</h2><p className="mt-1 text-xs text-text-muted">Add other habits into the same total. The goal shows how much each one contributed.</p></div>
      {combinable.map((source) => <label key={source.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={extras.includes(source.id)} onChange={(event) => setExtras((current) => event.target.checked ? [...current, source.id] : current.filter((x) => x !== source.id))} className="size-4 accent-[var(--accent)]" />{source.label}</label>)}
    </Card> : null}
    {cadenceAvailable ? <Card className="space-y-3">
      <div><h2 className="text-sm font-semibold">Pace it (optional)</h2><p className="mt-1 text-xs text-text-muted">Also aim for a number each week or month. It is counted from the same source.</p></div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Per" htmlFor="cadence"><select id="cadence" value={cadence} onChange={(event) => setCadence(event.target.value as typeof cadence)} className={inputClass}><option value="">No period target</option><option value="weekly">Week</option><option value="monthly">Month</option></select></Field>
        {cadence ? <Field label="Target per period" htmlFor="cadence-target"><input id="cadence-target" type="number" min={0.0001} step="any" required value={cadenceTarget} onChange={(event) => setCadenceTarget(event.target.value)} className={inputClass} /></Field> : null}
      </div>
    </Card> : null}
    </>}
    <Card><div className="grid grid-cols-2 gap-3"><Field label="Start" htmlFor="start"><input id="start" type="date" required value={startsOn} onChange={(event) => setStartsOn(event.target.value)} className={inputClass} /></Field><Field label="Deadline (optional)" htmlFor="due"><input id="due" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} className={inputClass} /></Field></div></Card>
    {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
    <Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Creating…" : "Create goal"}</Button>
  </form>;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="block text-sm text-text-secondary"><span className="mb-1.5 block">{label}</span>{children}</label>;
}

const inputClass = "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-accent";
