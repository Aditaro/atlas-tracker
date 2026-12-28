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
  const [kind, setKind] = useState<string | null>(null);
  const [hits, setHits] = useState<AnilistHit[] | null>(null);
  const [mine, setMine] = useState(() => new Set(owned));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { act, error: saveError, pending: saving } = useAct();
  const [byNameId] = useState(newId);
  /** The AniList title being added. */
  const [adding, setAdding] = useState<number | null>(null);
  /** What Add still needs, in words. */
  const missing = !words.trim() ? (kind ? "Type a title to add it." : "Type a title and pick what it is.") : kind ? null : "Pick what it is.";

  async function search() {
    if (!words.trim()) return setError("Type a title first");
    setBusy(true); setError(null);
    const res = await jsonRequest(`/api/media/anilist?q=${encodeURIComponent(words)}`, "GET");
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "Couldn't search. You can still add it yourself below.");
    setHits(res.body.results);
  }
  async function add(hit: AnilistHit, status: (typeof MEDIA_STATUSES)[number]) {
    const { anilistId, kind, title, total } = hit;
    setAdding(anilistId);
    const res = await jsonRequest("/api/media/anilist", "POST", { entries: [{ anilistId, kind, title, total, status, done: status === "completed" ? total ?? 0 : 0, rating: null, startedOn: null, finishedOn: null, comment: null }] });
    setAdding(null);
    if (!res.ok) return setError("That didn't save. Try again.");
    setMine((s) => new Set(s).add(anilistId)); setError(null); router.refresh();
  }
  async function byName() {
    if (missing) return;
    setError(null);
    await act("/api/media", "POST", { id: byNameId, kind, title: words.trim() }, () => router.push("/media?status=planned"));
  }

  return { words, setWords: (typed: string) => { setWords(typed); setError(null); }, kind, setKind, missing, hits, mine, busy, saving, adding, error: error ?? saveError, search, add, byName };
}
