"use client";

import { keyOf, useGoalForm } from "@/components/goals/use-goal-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { aggregationsForGoalSource, type GoalSourceOption, type GoalSourceType } from "@/lib/goals-shared";
import { FormError } from "@/components/ui/form";
import type { ProjectRow } from "@/lib/queries/tasks";

const sourceLabel: Record<GoalSourceType, string> = { habit: "Habit", metric_series: "Measure", account: "Account", task: "Tasks", workout: "Workouts", hobby: "Hobby or skill" };
const aggregationLabel = { count: "Times completed", sum: "Total recorded", streak: "Current streak", latest: "Latest value", balance: "Current balance" } as const;

export function GoalForm({ sources, today, notes = false, projects, project }: { sources: GoalSourceOption[]; today: string; notes?: boolean; projects: ProjectRow[]; project?: string }) {
  const {
    byNotes, setByNotes, title, setTitle, projectId, setProjectId, description, setDescription, targetValue, setTargetValue, unit, setUnit,
    startsOn, setStartsOn, dueOn, setDueOn, sourceKey, selected, chooseSource, direction, setDirection,
    aggregation, chooseAggregation, cadenceAvailable, cadence, setCadence, cadenceTarget, setCadenceTarget,
    combinable, extras, toggleExtra, pending, error, submit,
  } = useGoalForm({ sources, today, notes, project });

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
      {selected ? <Field label="Progress method" htmlFor="aggregation"><select id="aggregation" value={aggregation} onChange={(event) => chooseAggregation(event.target.value as typeof aggregation)} className={inputClass}>{aggregationsForGoalSource(selected.type).map((item) => <option key={item} value={item}>{aggregationLabel[item]}</option>)}</select></Field> : null}
      <fieldset><legend className="mb-1.5 text-sm text-text-secondary">Success means</legend><div className="flex flex-wrap gap-2">{(["increase", "decrease"] as const).map((value) => <button key={value} type="button" onClick={() => setDirection(value)} aria-pressed={direction === value} className={`h-11 rounded-lg border px-3 text-sm ${direction === value ? "border-accent bg-accent/10" : "border-border bg-surface-2 text-text-secondary"}`}>{value === "increase" ? "Reach at least the target" : "Get down to the target"}</button>)}</div></fieldset>
    </Card>
    {combinable.length > 0 ? <Card>
      <div className="mb-1"><h2 className="text-sm font-semibold">Also count (optional)</h2><p className="mt-1 text-xs text-text-muted">Add other habits into the same total. The goal shows how much each one contributed.</p></div>
      {combinable.map((source) => <label key={source.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={extras.includes(source.id)} onChange={(event) => toggleExtra(source.id, event.target.checked)} className="size-4" />{source.label}</label>)}
    </Card> : null}
    {cadenceAvailable ? <Card className="space-y-3">
      <div><h2 className="text-sm font-semibold">Pace it (optional)</h2><p className="mt-1 text-xs text-text-muted">Also aim for a number each week or month. It is counted from the same source.</p></div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Per" htmlFor="cadence"><select id="cadence" value={cadence} onChange={(event) => setCadence(event.target.value as typeof cadence)} className={inputClass}><option value="">No period target</option><option value="weekly">Week</option><option value="monthly">Month</option></select></Field>
        {cadence ? <Field label="Target per period" htmlFor="cadence-target"><input id="cadence-target" type="number" min={0.0001} step="any" required value={cadenceTarget} onChange={(event) => setCadenceTarget(event.target.value)} className={inputClass} /></Field> : null}
      </div>
    </Card> : null}
    </>}
    <Card><div className="grid grid-cols-2 gap-3"><Field label="Start" htmlFor="start"><input id="start" type="date" required value={startsOn} onChange={(event) => setStartsOn(event.target.value)} className={inputClass} /></Field><Field label="Deadline (optional)" htmlFor="due"><input id="due" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} className={inputClass} /></Field></div>
      {projects.length ? <div className="mt-4"><Field label="Project (optional)" htmlFor="project"><select id="project" value={projectId} onChange={(event) => setProjectId(event.target.value)} className={inputClass}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></div> : null}
    </Card>
    <FormError error={error} />
    <Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Creating…" : "Create goal"}</Button>
  </form>;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="block text-sm text-text-secondary"><span className="mb-1.5 block">{label}</span>{children}</label>;
}

const inputClass = "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-accent";
