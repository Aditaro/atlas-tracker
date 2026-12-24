"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS as INPUT, useAct } from "@/components/ui/form";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { MEDIA_KINDS, MEDIA_STATUSES, STATUS_LABEL, type AnilistEntry, type AnilistHit } from "@/lib/media-shared";

type Status = (typeof MEDIA_STATUSES)[number];
const chip = (on: boolean) => `min-h-11 rounded-full border px-3.5 text-sm capitalize ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

/** Find it, then say which list it belongs on. Films, shows, books and games are added by name. */
export function AddMedia({ owned }: { owned: number[] }) {
  const router = useRouter();
  const [words, setWords] = useState("");
  const [hits, setHits] = useState<AnilistHit[] | null>(null);
  const [mine, setMine] = useState(() => new Set(owned));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    if (!words.trim()) return setError("Type a title first");
    setBusy(true); setError(null);
    const res = await jsonRequest(`/api/media/anilist?q=${encodeURIComponent(words)}`, "GET");
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "Couldn't search. You can still add it by name below.");
    setHits(res.body.results);
  }
  async function add(hit: AnilistHit, status: Status) {
    const { anilistId, kind, title, total } = hit;
    const res = await jsonRequest("/api/media/anilist", "POST", { entries: [{ anilistId, kind, title, total, status, done: status === "completed" ? total ?? 0 : 0, rating: null, startedOn: null, finishedOn: null, comment: null }] });
    if (!res.ok) return setError("That didn't save. Try again.");
    setMine((s) => new Set(s).add(anilistId)); setError(null); router.refresh();
  }
  async function byName(kind: string) {
    if (!words.trim()) return setError("Type a title first");
    const res = await jsonRequest("/api/media", "POST", { id: newId(), kind, title: words.trim() });
    if (!res.ok) return setError(res.body?.error ?? "That didn't save. Try again.");
    router.push("/media?status=planned"); router.refresh();
  }

  return (
    <div className="mt-4 space-y-5">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <input aria-label="Title" value={words} onChange={(e) => setWords(e.target.value)} autoFocus maxLength={200} placeholder="Frieren, One Piece…" className={INPUT.replace("mt-1 ", "")} />
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Looking…" : "Search"}</Button>
      </form>
      <p className="text-xs text-text-muted">Search looks up anime and manga on AniList. Only the words you type are sent.</p>
      <FormError error={error} />
      {hits?.length === 0 ? <p className="text-sm text-text-secondary">AniList has nothing by that name. Try fewer words, or add it by name.</p> : null}
      {hits?.length ? (
        <ul className="space-y-4">
          {hits.map((hit) => (
            <li key={hit.anilistId} className="flex gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- inline picture, no outside request */}
              {hit.cover ? <img src={hit.cover} alt="" className="h-28 w-[4.7rem] shrink-0 rounded-lg object-cover" /> : <span className="h-28 w-[4.7rem] shrink-0 rounded-lg bg-surface-2" />}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-medium">{hit.title}</p>
                <p className="mt-0.5 text-xs text-text-muted">{[hit.kind === "anime" ? "Anime" : "Manga", hit.format?.replaceAll("_", " ").toLowerCase(), hit.year, hit.total ? `${hit.total} ${hit.kind === "anime" ? "episodes" : "chapters"}` : null].filter(Boolean).join(" · ")}</p>
                {mine.has(hit.anilistId) ? <p className="mt-3 text-sm text-good">In your list</p> : (
                  <div className="mt-2 flex flex-wrap gap-2">{([["planned", "Plan"], ["in_progress", hit.kind === "anime" ? "Watching" : "Reading"], ["completed", "Done"]] as const).map(([s, label]) => <button key={s} type="button" onClick={() => add(hit, s)} className={chip(false)}>{label}</button>)}</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm text-text-secondary">Or add it by name as a</legend>
        <div className="flex flex-wrap gap-2">{MEDIA_KINDS.map((k) => <button key={k} type="button" onClick={() => byName(k)} className={chip(false)}>{k}</button>)}</div>
      </fieldset>
    </div>
  );
}

/** Read a public AniList profile, then bring over only what's ticked. */
export function ImportAnilist({ owned }: { owned: number[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [entries, setEntries] = useState<AnilistEntry[] | null>(null);
  const [lists, setLists] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [update, setUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const have = new Set(owned);
  const key = (e: AnilistEntry) => `${e.kind}:${e.status}`;
  const groups = [...new Set((entries ?? []).map(key))].sort();
  const chosen = (entries ?? []).filter((e) => lists.has(key(e)) && !off.has(e.anilistId));
  const toggle = <T,>(set: Set<T>, value: T) => { const next = new Set(set); if (!next.delete(value)) next.add(value); return next; };

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setDone("");
    const res = await jsonRequest(`/api/media/anilist?user=${encodeURIComponent(name.trim())}`, "GET");
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "Couldn't read that list.");
    const list = res.body.entries as AnilistEntry[];
    if (!list.length) return setError("That profile's lists are empty.");
    setEntries(list); setOff(new Set()); setLists(new Set(list.map(key)));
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

  return (
    <div className="mt-4 space-y-5">
      <form onSubmit={read} className="flex gap-2">
        <input aria-label="AniList username" value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} autoCapitalize="none" autoCorrect="off" placeholder="Your AniList username" className={INPUT.replace("mt-1 ", "")} />
        <Button type="submit" variant={entries ? "surface" : "primary"} disabled={busy}>{busy && !entries ? "Reading…" : "Read lists"}</Button>
      </form>
      <p className="text-xs text-text-muted">Your AniList profile must be public. Atlas reads it once and never signs in or changes it.</p>
      <FormError error={error} />
      {done ? <p role="status" className="text-sm text-good">{done} Covers fill in on the Media page.</p> : null}
      {entries ? (
        <>
          <ul className="divide-y divide-border rounded-card bg-surface">
            {groups.map((g) => {
              const items = entries.filter((e) => key(e) === g), [kind, status] = g.split(":");
              const on = items.filter((e) => !off.has(e.anilistId)).length;
              return (
                <li key={g} className="px-4 py-2">
                  <div className="flex items-center gap-3">
                    <label className="flex min-h-11 flex-1 items-center gap-3 text-sm"><input type="checkbox" checked={lists.has(g)} onChange={() => setLists((s) => toggle(s, g))} className="size-5 accent-accent" /><span className="flex-1 capitalize">{kind}: {STATUS_LABEL[status as Status].toLowerCase()}</span><span data-numeric className="text-xs text-text-muted">{lists.has(g) ? on : 0} of {items.length}</span></label>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(open === g ? null : g)} aria-expanded={open === g}>{open === g ? "Hide" : "Choose"}</Button>
                  </div>
                  {open === g ? (
                    <ul className="max-h-80 overflow-y-auto pb-2">
                      {items.map((e) => <li key={e.anilistId}><label className="flex min-h-11 items-center gap-3 pl-8 text-sm"><input type="checkbox" disabled={!lists.has(g)} checked={lists.has(g) && !off.has(e.anilistId)} onChange={() => setOff((s) => toggle(s, e.anilistId))} className="size-5 accent-accent" /><span className="min-w-0 flex-1 truncate">{e.title}</span>{have.has(e.anilistId) ? <span className="text-xs text-text-muted">have it</span> : null}</label></li>)}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {chosen.some((e) => have.has(e.anilistId)) ? <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} className="size-5 accent-accent" />Also update progress and status on ones I already have</label> : null}
          <Button type="button" variant="primary" size="lg" disabled={busy || !chosen.length} onClick={save}>{busy ? "Importing…" : `Import ${chosen.length}`}</Button>
        </>
      ) : null}
    </div>
  );
}

export type MediaRow = { id: string; kind: string; title: string; status: Status; progress: string | null; done: number; total: number | null; startedOn: string | null; finishedOn: string | null; rating: number | null; comment: string | null };

export function EditMedia({ item }: { item: MediaRow }) {
  const router = useRouter();
  const { act, error } = useAct();
  const [status, setStatus] = useState<Status>(item.status);
  const [rating, setRating] = useState(item.rating);
  return (
    <form className="mt-4 space-y-5" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "").trim() || null;
      void act(`/api/media/${item.id}`, "PATCH", { status, rating, done: Number(s("done") ?? 0), total: s("total") ? Number(s("total")) : null, startedOn: s("startedOn"), finishedOn: s("finishedOn"), comment: s("comment") }, () => router.push(`/media?status=${status}`));
    }}>
      <fieldset><legend className="mb-2 text-sm text-text-secondary">List</legend><div className="flex flex-wrap gap-2">{MEDIA_STATUSES.map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={chip(status === s)}>{STATUS_LABEL[s]}</button>)}</div></fieldset>
      <fieldset><legend className="mb-2 text-sm text-text-secondary">Your score</legend><div className="grid grid-cols-5 gap-2 sm:grid-cols-10">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" aria-pressed={rating === n} onClick={() => setRating(rating === n ? null : n)} className={`h-11 rounded-lg border text-sm ${rating === n ? "border-accent bg-accent/15 font-semibold" : "border-border bg-surface-2 text-text-secondary"}`}>{n}</button>)}</div></fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-text-secondary">Watched or read<input name="done" type="number" inputMode="numeric" min={0} defaultValue={item.done} className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Out of<input name="total" type="number" inputMode="numeric" min={1} defaultValue={item.total ?? ""} placeholder="unknown" className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Started<input name="startedOn" type="date" defaultValue={item.startedOn ?? ""} className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Finished<input name="finishedOn" type="date" defaultValue={item.finishedOn ?? ""} className={INPUT} /></label>
      </div>
      <label className="block text-sm text-text-secondary">What did you think?<textarea name="comment" defaultValue={item.comment ?? ""} maxLength={4000} rows={5} className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-base text-text" /></label>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="lg" className="flex-1 sm:flex-none">Save</Button>
        <Button type="button" size="lg" variant="ghost" onClick={() => { if (confirm(`Delete “${item.title}”?`)) void act(`/api/media/${item.id}`, "DELETE", undefined, () => router.push("/media")); }}>Delete</Button>
      </div>
    </form>
  );
}
