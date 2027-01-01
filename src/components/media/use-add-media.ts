"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { hasSteps, type MEDIA_STATUSES, type MediaKind } from "@/lib/media-shared";

/** Adding a title: what it is, how far along you are, and which list it goes on. */
export function useAddMedia() {
  const router = useRouter();
  const [id] = useState(newId);
  const [words, setWords] = useState("");
  const [kind, setKind] = useState<MediaKind | null>(null);
  const [done, setDone] = useState("");
  const [total, setTotal] = useState("");
  const [picked, setPicked] = useState<(typeof MEDIA_STATUSES)[number] | null>(null);
  const { act, error, pending } = useAct();
  /** What Add still needs, in words. */
  const missing = !words.trim() ? (kind ? "Type a title to add it." : "Type a title and pick what it is.") : kind ? null : "Pick what it is.";
  const counted = kind !== null && hasSteps(kind), seen = counted ? Number(done) : 0, all = (counted && Number(total)) || null;
  /** Your numbers say which list it's on, until you choose one yourself. */
  const status = picked ?? (all && seen >= all ? "completed" : seen ? "in_progress" : "planned");

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (missing) return;
    void act("/api/media", "POST", { id, kind, title: words.trim(), status, done: seen || (status === "completed" ? all ?? 0 : 0), total: all }, () => router.push(`/media?status=${status}`));
  }

  return { words, setWords, kind, setKind, done, setDone, total, setTotal, status, setStatus: setPicked, missing, error, pending, add };
}
