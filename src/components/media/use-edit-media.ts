"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MediaRow } from "@/components/media/media-list";
import { useAct } from "@/components/ui/use-act";
import { hasSteps } from "@/lib/media-shared";

/** Changing one title's list, score and details. */
export function useEditMedia(item: MediaRow) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const [status, setStatus] = useState(item.status);
  const [rating, setRating] = useState(item.rating);
  const [kind, setKind] = useState(item.kind);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "").trim() || null;
    void act(`/api/media/${item.id}`, "PATCH", { kind, status, rating, startedOn: s("startedOn"), finishedOn: s("finishedOn"), comment: s("comment"), 
      // Films, games and the rest have no episodes to count, so they keep a progress note in words.
      ...(hasSteps(kind) ? { done: Number(s("done") ?? 0), total: s("total") ? Number(s("total")) : null } : { progress: s("progress") }),
    }, () => router.push(`/media?status=${status}`));
  }

  return { kind, setKind, status, setStatus, rating, setRating, error, pending, submit };
}
