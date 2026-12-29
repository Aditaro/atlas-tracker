"use client";

import { useNoteForm } from "@/components/notes/use-note-form";
import { Button } from "@/components/ui/button";
import { DraftNotice } from "@/components/ui/draft-notice";
import { cn } from "@/lib/cn";
import { promptTemplate } from "@/lib/reflection";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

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
    <label key="title" className="block text-sm text-text-secondary">Title
      <input value={values.title} onChange={(e) => set("title", e.target.value)} required maxLength={160}
        autoFocus={!editing && !journal} className={cn(INPUT_CLASS, !journal && "h-13 font-display text-xl font-bold")} placeholder="What do you want to remember?" />
    </label>
  );

  return (
    <form onSubmit={submit} className="mt-3 max-w-[42rem] space-y-5">
      <DraftNotice restored={restored} onDiscard={discard} />
      {/* A note starts with its name. A journal entry starts with writing; everything else can wait. */}
      {journal ? null : title}
      <div>
        <label className="block text-sm text-text-secondary">{journal ? "What\u2019s on your mind?" : "Note"}
          <textarea value={values.bodyMd} onChange={(e) => set("bodyMd", e.target.value)} rows={journal ? 9 : 14} autoFocus={!editing && journal}
            className={cn(INPUT_CLASS, "field-sizing-content h-auto max-h-[70dvh] min-h-64 resize-y p-4 text-base leading-[1.7]")}
            placeholder={journal ? "What happened?\n\nWhat helped or mattered?\n\nWhat was difficult?\n\nOne kind next step…" : "# A useful heading\n\nWrite normally, or link another note with [[Its title]]."} />
        </label>
        <p className="mt-2 text-[0.8125rem] text-text-muted">{journal ? "All reflection prompts are optional. A few honest lines are enough." : <>Use <span className="font-mono">[[A note title]]</span> to create a link. It will connect when that note exists.</>}</p>
      </div>
      {journal ? ([["mood", "Mood"], ["energy", "Energy"]] as const).map(([key, label]) => (
        <fieldset key={key}>
          <legend className="mb-1.5 text-sm text-text-secondary">{label} <span className="text-text-muted">1 low, 5 high</span></legend>
          <div className="segs">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" data-numeric aria-pressed={values[key] === n} aria-label={`${label} ${n} of 5`} onClick={() => set(key, values[key] === n ? null : n)}>{n}</button>)}
          </div>
        </fieldset>
      )) : null}
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="lg" className="flex-1 sm:flex-none" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : journal ? "Save entry" : "Create note"}</Button>
        <Button type="button" size="lg" onClick={cancel}>Cancel</Button>
      </div>
      {journal ? (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">A two-minute reflection (optional)</summary>
          <p className="mt-1 text-[0.9375rem] font-medium">{prompts.title}</p>
          <ul className="mt-1 list-inside list-disc text-[0.8125rem] text-text-muted">{prompts.questions.map((question) => <li key={question}>{question}</li>)}</ul>
          {!values.bodyMd.trim() ? <Button type="button" size="sm" className="mt-3" onClick={() => set("bodyMd", promptTemplate(prompts))}>Start with these prompts</Button> : null}
        </details>
      ) : null}
      <section className="space-y-4 border-t border-border pt-5">
        {journal ? title : null}
        <label className="block text-sm text-text-secondary">Tags <span className="text-text-muted">(comma separated; work/projects nests)</span>
          <input value={values.tags ?? ""} onChange={(e) => set("tags", e.target.value)} maxLength={600} className={INPUT_CLASS} placeholder="work/projects, reading" />
        </label>
        <label className="block text-sm text-text-secondary">Date {journal ? null : <span className="text-text-muted">(optional)</span>}
          <input type="date" value={values.date ?? ""} onChange={(e) => set("date", e.target.value || null)} className={INPUT_CLASS} />
        </label>
        <div className="flex items-center justify-between gap-6">
          <div className="segs flex-1">
            {(["note", "journal"] as const).map((kind) => <button key={kind} type="button" aria-pressed={values.kind === kind} onClick={() => set("kind", kind)} className="capitalize">{kind}</button>)}
          </div>
          <label className="flex items-center gap-2 text-sm text-text-secondary"><input type="checkbox" checked={values.pinned} onChange={(e) => set("pinned", e.target.checked)} />Pin</label>
        </div>
      </section>
    </form>
  );
}
