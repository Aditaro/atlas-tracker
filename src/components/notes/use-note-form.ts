"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { NoteFormValues } from "@/components/notes/note-form";
import { useDraft } from "@/components/ui/use-draft";
import { jsonRequest } from "@/lib/api-client";
import { dailyReflectionPrompts } from "@/lib/reflection";

const BLANK: NoteFormValues = { title: "", bodyMd: "", kind: "note", date: null, pinned: false, mood: null, energy: null, tags: "" };

/** Writing a note or journal entry, kept as a draft until it saves. */
export function useNoteForm(initial?: NoteFormValues) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const { id, values, setValues, restored, clear, discard } = useDraft(
    initial?.id ?? `new:${initial?.kind ?? "note"}:${initial?.date ?? initial?.title ?? ""}`, initial ?? BLANK, initial?.id);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prompts = dailyReflectionPrompts(values.date ?? values.title ?? "today");

  function set<K extends keyof NoteFormValues>(key: K, value: NoteFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const send = (update: boolean) => jsonRequest(update ? `/api/notes/${id}` : "/api/notes", update ? "PATCH" : "POST", { ...values, id });
    let response = await send(editing);
    // It was already created and only the reply was lost: save what was typed since.
    if (response.ok && response.body?.replayed) response = await send(true);
    if (response.ok) {
      clear();
      router.push(`/notes/${id}`);
      router.refresh();
      return;
    }
    setError(response.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { editing, values, set, restored, discard, prompts, pending, error, submit, cancel: () => { clear(); router.back(); } };
}
