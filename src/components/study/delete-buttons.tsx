"use client";

import { ActButton } from "@/components/ui/act-button";

export function DeleteStudySession({ id, intention }: { id: string; intention: string }) {
  return <ActButton url={`/api/study/sessions/${id}`} method="DELETE" ask="Delete this session?" aria-label={`Delete ${intention}`}>Delete</ActButton>;
}

/** Archives the mode (the existing preset route), so past sessions that used it keep their name. */
export function DeleteTimerMode({ id, name }: { id: string; name: string }) {
  return <ActButton url={`/api/study/presets/${id}`} method="DELETE" ask="Delete this timer mode?" aria-label={`Delete ${name}`}>Delete</ActButton>;
}
