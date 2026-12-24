"use client";

import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS, useAct } from "@/components/ui/form";
import { newId } from "@/lib/ids";

/** What you did towards a goal, in your own words. */
export function GoalNoteBox({ goalId, title, today }: { goalId: string; title: string; today: string }) {
  const { act, error, pending } = useAct();
  const [body, setBody] = useState("");
  const [id, setId] = useState(newId); // kept until it saves, so a double tap writes once
  return (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void act(`/api/goals/${goalId}/notes`, "POST", { id, date: today, body }, () => { setBody(""); setId(newId()); }); }}>
      <textarea aria-label={`Today's note for ${title}`} rows={2} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="How did it go today?" className={`${INPUT_CLASS} mt-0 h-auto py-2`} />
      <Button type="submit" size="sm" className="h-11" disabled={pending || !body.trim()}>{pending ? "Saving…" : "Add note"}</Button>
      <FormError error={error} />
    </form>
  );
}

const SHOWN = 3;

export function GoalNotes({ goalId, notes }: { goalId: string; notes: { id: string; label: string; body: string }[] }) {
  const row = (n: (typeof notes)[number]) => (
    <li key={n.id} className="flex items-start justify-between gap-2 py-2">
      <span className="min-w-0 pt-1 text-sm"><span className="block text-xs text-text-muted">{n.label}</span><span className="break-words whitespace-pre-wrap">{n.body}</span></span>
      <ActButton url={`/api/goals/${goalId}/notes/${n.id}`} method="DELETE" ask="Delete this note?" aria-label={`Delete the note from ${n.label}`}>Delete</ActButton>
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
