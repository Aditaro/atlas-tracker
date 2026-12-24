"use client";

import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { CHALLENGE_RULE_KINDS, type ChallengeInput } from "@/lib/challenges-shared";
import { challengeExample, CHALLENGE_EXAMPLES } from "@/lib/examples";
import { newId } from "@/lib/ids";

type DraftRule = ChallengeInput["rules"][number];

const RULE_KIND_LABEL: Record<(typeof CHALLENGE_RULE_KINDS)[number], string> = {
  bool: "Check off", count: "Count", duration: "Duration", metric: "Measure", note: "Write a note",
};

function blankRule(): DraftRule {
  return { label: "", kind: "bool", targetValue: null, unit: null };
}

/** A short, intentional builder: manual rules first, automatic sources later. */
export function ChallengeForm({ example }: { example?: string }) {
  const router = useRouter();
  const picked = challengeExample(example);
  const [id] = useState(newId);
  const [name, setName] = useState(picked?.name ?? "");
  const [description, setDescription] = useState(picked?.description ?? "");
  const [durationDays, setDurationDays] = useState(picked?.durationDays ?? 30);
  const [strictMode, setStrictMode] = useState(picked?.strictMode ?? true);
  const [rules, setRules] = useState<DraftRule[]>(
    picked ? picked.rules.map((rule) => ({ ...rule })) : [blankRule()],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyExample(key: string) {
    const next = CHALLENGE_EXAMPLES[key];
    setName(next.name);
    setDescription(next.description);
    setDurationDays(next.durationDays);
    setStrictMode(next.strictMode);
    setRules(next.rules.map((rule) => ({ ...rule })));
  }

  function updateRule(index: number, patch: Partial<DraftRule>) {
    setRules((current) => current.map((rule, i) => i === index ? { ...rule, ...patch } : rule));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = await fetch("/api/challenges", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, name, description: description || null, durationDays, strictMode, rules }),
    }).catch(() => null);
    if (response?.ok) {
      router.push("/challenges");
      router.refresh();
      return;
    }
    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return <form onSubmit={submit} className="mt-4 space-y-4">
    <Card className="space-y-3"><p className="text-sm text-text-secondary">Start from an example</p><div className="flex flex-wrap gap-2">{Object.entries(CHALLENGE_EXAMPLES).map(([key, example]) => <button key={key} type="button" onClick={() => applyExample(key)} className="min-h-11 rounded-full border border-border bg-surface-2 px-3 text-sm text-text-secondary transition-colors hover:bg-surface-3">{example.label}</button>)}</div></Card>
    <Card className="space-y-4">
      <Field label="Challenge name" htmlFor="name"><input id="name" required autoFocus={!picked} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="30 days of focused study" className={inputClass} /></Field>
      <Field label="Why this matters (optional)" htmlFor="description"><textarea id="description" rows={3} maxLength={2_000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A concise commitment for this season." className={inputClass} /></Field>
      <Field label="Length" htmlFor="duration"><div className="flex items-center gap-2"><input id="duration" type="number" min={1} max={3650} required value={durationDays} onChange={(event) => setDurationDays(Number(event.target.value))} className={`${inputClass} w-28`} /><span className="text-sm text-text-muted">days</span></div></Field>
    </Card>
    <Card className="space-y-3">
      <div><h2 className="text-sm font-semibold">Daily rules</h2><p className="mt-1 text-xs text-text-muted">Keep these concrete. You will record them once per day.</p></div>
      <div className="space-y-3">{rules.map((rule, index) => <div key={index} className="rounded-lg border border-border bg-surface-2 p-3">
        <div className="flex gap-2"><input aria-label={`Rule ${index + 1} name`} required maxLength={120} value={rule.label} onChange={(event) => updateRule(index, { label: event.target.value })} placeholder="Read 20 pages" className={`${inputClass} min-w-0 flex-1`} />{rules.length > 1 ? <button type="button" onClick={() => setRules((current) => current.filter((_, i) => i !== index))} aria-label={`Remove rule ${index + 1}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-surface-3 hover:text-critical"><Trash2 className="size-4" /></button> : null}</div>
        <div className="mt-2 grid grid-cols-2 gap-2"><select aria-label={`Rule ${index + 1} type`} value={rule.kind} onChange={(event) => { const kind = event.target.value as DraftRule["kind"]; updateRule(index, { kind, targetValue: kind === "bool" || kind === "note" ? null : rule.targetValue ?? 1 }); }} className={inputClass}>{CHALLENGE_RULE_KINDS.map((kind) => <option key={kind} value={kind}>{RULE_KIND_LABEL[kind]}</option>)}</select>{rule.kind !== "bool" && rule.kind !== "note" ? <div className="flex min-w-0 gap-2"><input aria-label={`Rule ${index + 1} target`} type="number" min={0.001} step="any" required value={rule.targetValue ?? ""} onChange={(event) => updateRule(index, { targetValue: Number(event.target.value) })} className={`${inputClass} min-w-0`} /><input aria-label={`Rule ${index + 1} unit`} maxLength={32} value={rule.unit ?? ""} onChange={(event) => updateRule(index, { unit: event.target.value || null })} placeholder="minutes" className={`${inputClass} min-w-0`} /></div> : <p className="self-center text-xs text-text-muted">{rule.kind === "note" ? "Done once you write something" : "Simply done or not"}</p>}</div>
      </div>)}</div>
      <button type="button" onClick={() => setRules((current) => [...current, blankRule()])} disabled={rules.length >= 12} className={cn("inline-flex h-10 items-center gap-2 rounded-lg px-2 text-sm text-accent hover:bg-surface-2 disabled:opacity-50")}><Plus className="size-4" />Add rule</button>
    </Card>
    <Card><label className="flex gap-3 text-sm"><input type="checkbox" checked={strictMode} onChange={(event) => setStrictMode(event.target.checked)} className="mt-0.5 size-4 accent-accent" /><span><span className="font-medium">Strict mode</span><span className="mt-1 block text-xs text-text-muted">A missed day ends this attempt. Turn it off when you want completion percentage without a reset.</span></span></label></Card>
    {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
    <Button type="submit" variant="primary" size="lg" disabled={pending}>{pending ? "Creating…" : "Start challenge"}</Button>
  </form>;
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="block text-sm text-text-secondary"><span className="mb-1.5 block">{label}</span>{children}</label>;
}

const inputClass = "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-accent";
