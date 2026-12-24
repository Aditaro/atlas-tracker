"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MediaRow } from "@/components/media/media-list";
import { useAct } from "@/components/ui/use-act";

/** Changing one title's list, score and details, or deleting it. */
export function useEditMedia(item: MediaRow) {
  const router = useRouter();
  const { act, error } = useAct();
  const [status, setStatus] = useState(item.status);
  const [rating, setRating] = useState(item.rating);
  /** Films, games and the rest have no episodes to count, so they keep a progress note in words. */
  const progressInWords = ["movie", "game", "other"].includes(item.kind);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "").trim() || null;
    void act(`/api/media/${item.id}`, "PATCH", { status, rating, done: Number(s("done") ?? 0), total: s("total") ? Number(s("total")) : null, startedOn: s("startedOn"), finishedOn: s("finishedOn"), comment: s("comment"), ...(progressInWords && { progress: s("progress") }) }, () => router.push(`/media?status=${status}`));
  }
  const remove = () => void act(`/api/media/${item.id}`, "DELETE", undefined, () => router.push("/media"));

  return { status, setStatus, rating, setRating, progressInWords, error, submit, remove };
}
