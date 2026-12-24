"use client";

import { Plus, Trash2 } from "lucide-react";
import { useChallengeForm, type DraftRule } from "@/components/challenges/use-challenge-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { CHALLENGE_RULE_KINDS } from "@/lib/challenges-shared";
import { CHALLENGE_EXAMPLES } from "@/lib/examples";
import { FormError } from "@/components/ui/form";

const RULE_KIND_LABEL: Record<(typeof CHALLENGE_RULE_KINDS)[number], string> = {
  bool: "Check off", count: "Count", duration: "Duration", metric: "Measure", note: "Write a note",
};

/** A short, intentional builder: manual rules first, automatic sources later. */
export function ChallengeForm({ example }: { example?: string }) {
  const {
    startedFromExample, name, setName, description, setDescription, durationDays, setDurationDays, strictMode, setStrictMode,
    rules, updateRule, applyExample, addRule, removeRule, pending, error, submit,
  } = useChallengeForm(example);

  return <form onSubmit={submit} className="mt-4 space-y-4">
    <Card className="space-y-3"><p className="text-sm text-text-secondary">Start from an example</p><div className="flex flex-wrap gap-2">{Object.entries(CHALLENGE_EXAMPLES).map(([key, example]) => <button key={key} type="button" onClick={() => applyExample(key)} className="min-h-11 rounded-full border border-border bg-surface-2 px-3 text-sm text-text-secondary transition-colors hover:bg-surface-3">{example.label}</button>)}</div></Card>
    <Card className="space-y-4">
      <Field label="Challenge name" htmlFor="name"><input id="name" required autoFocus={!startedFromExample} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="30 days of focused study" className={inputClass} /></Field>
      <Field label="Why this matters (optional)" htmlFor="description"><textarea id="description" rows={3} maxLength={2_000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A concise commitment for this season." className={inputClass} /></Field>
      <Field label="Length" htmlFor="duration"><div className="flex items-center gap-2"><input id="duration" type="number" min={1} max={3650} required value={durationDays} onChange={(event) => setDurationDays(Number(event.target.value))} className={`${inputClass} w-28`} /><span className="text-sm text-text-muted">days</span></div></Field>
    </Card>
    <Card className="space-y-3">
      <div><h2 className="text-sm font-semibold">Daily rules</h2><p className="mt-1 text-xs text-text-muted">Keep these concrete. You will record them once per day.</p></div>
      <div className="space-y-3">{rules.map((rule, index) => <div key={index} className="rounded-lg border border-border bg-surface-2 p-3">
        <div className="flex gap-2"><input aria-label={`Rule ${index + 1} name`} required maxLength={120} value={rule.label} onChange={(event) => updateRule(index, { label: event.target.value })} placeholder="Read 20 pages" className={`${inputClass} min-w-0 flex-1`} />{rules.length > 1 ? <button type="button" onClick={() => removeRule(index)} aria-label={`Remove rule ${index + 1}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-surface-3 hover:text-critical"><Trash2 className="size-4" /></button> : null}</div>
        <div className="mt-2 grid grid-cols-2 gap-2"><select aria-label={`Rule ${index + 1} type`} value={rule.kind} onChange={(event) => { const kind = event.target.value as DraftRule["kind"]; updateRule(index, { kind, targetValue: kind === "bool" || kind === "note" ? null : rule.targetValue ?? 1 }); }} className={inputClass}>{CHALLENGE_RULE_KINDS.map((kind) => <option key={kind} value={kind}>{RULE_KIND_LABEL[kind]}</option>)}</select>{rule.kind !== "bool" && rule.kind !== "note" ? <div className="flex min-w-0 gap-2"><input aria-label={`Rule ${index + 1} target`} type="number" min={0.001} step="any" required value={rule.targetValue ?? ""} onChange={(event) => updateRule(index, { targetValue: Number(event.target.value) })} className={`${inputClass} min-w-0`} /><input aria-label={`Rule ${index + 1} unit`} maxLength={32} value={rule.unit ?? ""} onChange={(event) => updateRule(index, { unit: event.target.value || null })} placeholder="minutes" className={`${inputClass} min-w-0`} /></div> : <p className="self-center text-xs text-text-muted">{rule.kind === "note" ? "Done once you write something" : "Simply done or not"}</p>}</div>
      </div>)}</div>
      <button type="button" onClick={addRule} disabled={rules.length >= 12} className={cn("inline-flex h-10 items-center gap-2 rounded-lg px-2 text-sm text-accent hover:bg-surface-2 disabled:opacity-50")}><Plus className="size-4" />Add rule</button>
    </Card>
    <Card><label className="flex gap-3 text-sm"><input type="checkbox" checked={strictMode} onChange={(event) => setStrictMode(event.target.checked)} className="mt-0.5 size-4" /><span><span className="font-medium">Strict mode</span><span className="mt-1 block text-xs text-text-muted">A missed day ends this attempt. Turn it off when you want completion percentage without a reset.</span></span></label></Card>
    <FormError error={error} />
    <Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Creating…" : "Start challenge"}</Button>
  </form>;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="block text-sm text-text-secondary"><span className="mb-1.5 block">{label}</span>{children}</label>;
}

const inputClass = "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-accent";
