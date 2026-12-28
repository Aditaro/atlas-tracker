"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { IDEA_FOLDERS, type IdeaStatus } from "@/lib/mind-shared";

export type Idea = { id: string; title: string; body: string | null; status: IdeaStatus };

/** One form for both: a new idea, or `idea` with what you change about it. */
export function useIdeaForm(idea?: Idea, onSaved?: () => void) {
  const { act, error, pending } = useAct();
  // Kept until it saves, so trying again after a lost reply can't make a second one.
  const [id, setId] = useState(newId);
  const [title, setTitle] = useState(idea?.title ?? "");
  const [body, setBody] = useState(idea?.body ?? "");
  const [status, setStatus] = useState<IdeaStatus>(idea?.status ?? "raw");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const values = { title, body: body || null, status };
    if (!idea) return void act("/api/ideas", "POST", { id, ...values }, () => { setId(newId()); setTitle(""); setBody(""); setStatus("raw"); });
    // It leaves the folder you are looking at, so say where it went.
    void act(`/api/ideas/${idea.id}`, "PATCH", values, onSaved, undefined, status === idea.status ? undefined : `Moved to ${IDEA_FOLDERS[status].label}`);
  }

  return { title, setTitle, body, setBody, status, setStatus, error, pending, submit };
}
