"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import type { AnilistEntry } from "@/lib/media-shared";

const toggle = <T,>(set: Set<T>, value: T) => { const next = new Set(set); if (!next.delete(value)) next.add(value); return next; };

/** Which AniList list an entry is on, as "anime:completed". */
export const listKey = (e: AnilistEntry) => `${e.kind}:${e.status}`;

/** Reading a public AniList profile, ticking what to keep, and bringing it over. */
export function useImportAnilist() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [entries, setEntries] = useState<AnilistEntry[] | null>(null);
  const [lists, setLists] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Set<number>>(new Set());
  const [update, setUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const groups = [...new Set((entries ?? []).map(listKey))].sort();
  const chosen = (entries ?? []).filter((e) => lists.has(listKey(e)) && !off.has(e.anilistId));

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setDone("");
    const res = await jsonRequest(`/api/media/anilist?user=${encodeURIComponent(name.trim())}`, "GET");
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "Couldn't read that list.");
    const list = res.body.entries as AnilistEntry[];
    if (!list.length) return setError("That profile's lists are empty.");
    setEntries(list); setOff(new Set()); setLists(new Set(list.map(listKey)));
  }
  async function save() {
    setBusy(true); setError(null);
    const res = await jsonRequest("/api/media/anilist", "POST", { entries: chosen, update });
    setBusy(false);
    if (!res.ok) return setError("The import didn't save, and nothing was changed. Try again.");
    const { added, updated, skipped } = res.body;
    setDone(`Added ${added}${updated ? `, updated ${updated}` : ""}${skipped ? `, left ${skipped} you already had` : ""}.`);
    setEntries(null); router.refresh();
  }

  return {
    name, setName, entries, groups, chosen, lists, off, update, setUpdate, busy, error, done, read, save,
    toggleList: (list: string) => setLists((s) => toggle(s, list)),
    toggleTitle: (anilistId: number) => setOff((s) => toggle(s, anilistId)),
  };
}
