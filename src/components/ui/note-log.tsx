"use client";

import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { useNoteBox } from "@/components/ui/use-note-box";

/** What you did towards a goal or on a project, in your own words. `url` is where its notes live. */
export function NoteBox({ url, title, today, placeholder = "How did it go today?" }: { url: string; title: string; today: string; placeholder?: string }) {
  const { body, setBody, error, pending, submit } = useNoteBox(url, today);
  return (
    <form className="mt-3 space-y-2" onSubmit={submit}>
      <textarea aria-label={`Today's note for ${title}`} rows={2} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder} className={`${INPUT_CLASS} mt-0 h-auto py-2`} />
      <Button type="submit" size="sm" className="h-11" disabled={pending || !body.trim()}>{pending ? "Saving…" : "Add note"}</Button>
      <FormError error={error} />
    </form>
  );
}

const SHOWN = 3;

export function NoteLog({ url, notes }: { url: string; notes: { id: string; label: string; body: string }[] }) {
  const row = (n: (typeof notes)[number]) => (
    <li key={n.id} className="flex items-start justify-between gap-2 py-2">
      <span className="min-w-0 pt-1 text-sm"><span className="block text-xs text-text-muted">{n.label}</span><span className="break-words whitespace-pre-wrap">{n.body}</span></span>
      <ActButton icon="delete" url={`${url}/${n.id}`} method="DELETE" ask={`Delete the note from ${n.label}?`} preview={n.body} aria-label={`Delete the note from ${n.label}`}>Delete</ActButton>
    </li>
  );
  if (!notes.length) return null;
  return (
    <>
      <ul className="mt-3 divide-y divide-border">{notes.slice(0, SHOWN).map(row)}</ul>
      {notes.length > SHOWN ? <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-text-muted">{notes.length - SHOWN} earlier</summary><ul className="divide-y divide-border">{notes.slice(SHOWN).map(row)}</ul></details> : null}
    </>
  );
}
