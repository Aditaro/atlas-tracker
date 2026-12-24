"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import type { AnilistHit, MEDIA_STATUSES } from "@/lib/media-shared";

/** Searching AniList, and adding what it finds or a title by name. */
export function useAddMedia(owned: number[]) {
  const router = useRouter();
  const [words, setWords] = useState("");
  const [hits, setHits] = useState<AnilistHit[] | null>(null);
  const [mine, setMine] = useState(() => new Set(owned));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { act, error: saveError, pending: saving } = useAct();
  const [byNameId] = useState(newId);

  async function search() {
    if (!words.trim()) return setError("Type a title first");
    setBusy(true); setError(null);
    const res = await jsonRequest(`/api/media/anilist?q=${encodeURIComponent(words)}`, "GET");
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "Couldn't search. You can still add it by name below.");
    setHits(res.body.results);
  }
  async function add(hit: AnilistHit, status: (typeof MEDIA_STATUSES)[number]) {
    const { anilistId, kind, title, total } = hit;
    const res = await jsonRequest("/api/media/anilist", "POST", { entries: [{ anilistId, kind, title, total, status, done: status === "completed" ? total ?? 0 : 0, rating: null, startedOn: null, finishedOn: null, comment: null }] });
    if (!res.ok) return setError("That didn't save. Try again.");
    setMine((s) => new Set(s).add(anilistId)); setError(null); router.refresh();
  }
  async function byName(kind: string) {
    if (!words.trim()) return setError("Type a title first");
    setError(null);
    await act("/api/media", "POST", { id: byNameId, kind, title: words.trim() }, () => router.push("/media?status=planned"));
  }

  return { words, setWords, hits, mine, busy, saving, error: error ?? saveError, search, add, byName };
}
