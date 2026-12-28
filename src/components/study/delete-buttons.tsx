"use client";

import { ActButton } from "@/components/ui/act-button";

export function DeleteStudySession({ id, intention, preview }: { id: string; intention: string; preview?: string | null }) {
  return <ActButton icon="delete" url={`/api/study/sessions/${id}`} method="DELETE" ask={`Delete “${intention}”? Its notes and focus-time record go too.`} preview={preview} aria-label={`Delete ${intention}`}>Delete</ActButton>;
}

/** Archives the mode (the existing preset route), so past sessions that used it keep their name. */
export function DeleteTimerMode({ id, name }: { id: string; name: string }) {
  return <ActButton icon="delete" url={`/api/study/presets/${id}`} method="DELETE" ask={`Delete “${name}”? Past sessions keep its name and history.`} aria-label={`Delete ${name}`}>Delete</ActButton>;
}
