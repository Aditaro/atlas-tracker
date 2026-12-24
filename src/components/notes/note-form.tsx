"use client";

import { useNoteForm } from "@/components/notes/use-note-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DraftNotice } from "@/components/ui/draft-notice";
import { promptTemplate } from "@/lib/reflection";
import { FormError } from "@/components/ui/form";

export type NoteFormValues = {
  id?: string;
  title: string;
  bodyMd: string;
  kind: "note" | "journal";
  date: string | null;
  pinned: boolean;
  mood?: number | null;
  energy?: number | null;
  tags?: string;
};

export function NoteForm({ initial }: { initial?: NoteFormValues }) {
  const { editing, values, set, restored, discard, prompts, pending, error, submit, cancel } = useNoteForm(initial);
  const journal = values.kind === "journal";
  const title = (
    <label key="title" className="block text-sm text-text-secondary">
      <span className="mb-1.5 block">Title</span>
      <input value={values.title} onChange={(e) => set("title", e.target.value)} required maxLength={160}
        autoFocus={!editing && !journal} className={inputClass} placeholder="What do you want to remember?" />
    </label>
  );

  return (
    <form onSubmit={submit} className="mt-4 space-y-5">
      <DraftNotice restored={restored} onDiscard={discard} />
      {/* A note starts with its name. A journal entry starts with writing; everything else can wait. */}
      {journal ? null : title}
      <div>
        <label className="block text-sm text-text-secondary">
          <span className="mb-1.5 block">{journal ? "What\u2019s on your mind?" : "Note"}</span>
          <textarea value={values.bodyMd} onChange={(e) => set("bodyMd", e.target.value)} rows={journal ? 9 : 14} autoFocus={!editing && journal}
            className="min-h-56 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 text-base leading-relaxed text-text"
            placeholder={values.kind === "journal" ? "What happened?\n\nWhat helped or mattered?\n\nWhat was difficult?\n\nOne kind next step…" : "# A useful heading\n\nWrite normally, or link another note with [[Its title]]."} />
        </label>
        <p className="mt-2 text-xs text-text-muted">{values.kind === "journal" ? "All reflection prompts are optional. A few honest lines are enough." : <>Use <span className="font-mono">[[A note title]]</span> to create a link. It will connect when that note exists.</>}</p>
      </div>
      {journal ? (
        <div className="space-y-4">
          {([["mood", "Mood"], ["energy", "Energy"]] as const).map(([key, label]) => (
            <fieldset key={key}>
              <legend className="mb-2 text-sm text-text-secondary">{label} <span className="text-text-muted">1 low, 5 high</span></legend>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" aria-pressed={values[key] === n} aria-label={`${label} ${n} of 5`} onClick={() => set(key, values[key] === n ? null : n)}
                    className={`h-11 rounded-lg border text-sm transition-colors ${values[key] === n ? "border-accent bg-accent/15 font-semibold text-text" : "border-border bg-surface-2 text-text-secondary"}`}>{n}</button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      ) : null}
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="lg" className="flex-1 sm:flex-none" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : journal ? "Save entry" : "Create note"}</Button>
        <Button type="button" size="lg" onClick={cancel}>Cancel</Button>
      </div>
      {values.kind === "journal" ? <details className="mb-4 rounded-lg border border-border bg-surface-2 p-3"><summary className="cursor-pointer text-sm text-text-secondary">A two-minute reflection — optional</summary><p className="mt-2 text-sm font-medium">{prompts.title}</p><ul className="mt-1 list-inside list-disc text-xs text-text-muted">{prompts.questions.map((question) => <li key={question}>{question}</li>)}</ul>{!values.bodyMd.trim() ? <Button type="button" size="sm" className="mt-3" onClick={() => set("bodyMd", promptTemplate(prompts))}>Start with these prompts</Button> : null}</details> : null}
      <Card className="space-y-4">
        {journal ? title : null}
        <label className="block text-sm text-text-secondary">
          <span className="mb-1.5 block">Tags <span className="text-text-muted">(comma separated; work/projects nests)</span></span>
          <input value={values.tags ?? ""} onChange={(e) => set("tags", e.target.value)} maxLength={600} className={inputClass} placeholder="work/projects, reading" />
        </label>
        <label className="block text-sm text-text-secondary">
          <span className="mb-1.5 block">Date <span className="text-text-muted">{journal ? "" : "(optional)"}</span></span>
          <input type="date" value={values.date ?? ""} onChange={(e) => set("date", e.target.value || null)} className={inputClass} />
        </label>
        <div className="flex flex-wrap gap-2">
          {(["note", "journal"] as const).map((kind) => (
            <button key={kind} type="button" aria-pressed={values.kind === kind}
              onClick={() => set("kind", kind)}
              className={`h-10 rounded-lg border px-3 text-sm capitalize ${values.kind === kind ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`}>
              {kind}
            </button>
          ))}
          <label className="ml-auto flex h-10 items-center gap-2 text-sm text-text-secondary">
            <input type="checkbox" checked={values.pinned} onChange={(e) => set("pinned", e.target.checked)} className="size-5" />
            Pin
          </label>
        </div>
      </Card>
    </form>
  );
}

const inputClass = "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm outline-none focus:border-accent";
