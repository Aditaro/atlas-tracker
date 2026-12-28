"use client";

import { useState } from "react";
import { useAddMedia } from "@/components/media/use-add-media";
import { useEditMedia } from "@/components/media/use-edit-media";
import { listKey, useImportAnilist } from "@/components/media/use-import-anilist";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { MEDIA_KINDS, MEDIA_STATUSES, STATUS_LABEL } from "@/lib/media-shared";

type Status = (typeof MEDIA_STATUSES)[number];
const chip = (on: boolean) => `min-h-11 rounded-full border px-3.5 text-sm capitalize ${on ? "border-accent bg-accent/15 text-text" : "border-border bg-surface-2 text-text-secondary"}`;

/** Type the title, say what it is, add it: in any order. Where AniList is on, it can also be looked up there. */
export function AddMedia({ owned, anilist }: { owned: number[]; anilist: boolean }) {
  const { words, setWords, kind, setKind, missing, hits, mine, busy, saving, adding, error, search, add, byName } = useAddMedia(owned);
  return (
    <form className="mt-4 space-y-5" onSubmit={(e) => { e.preventDefault(); void (anilist ? search() : byName()); }}>
      <div className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm text-text-secondary">Title<input value={words} onChange={(e) => setWords(e.target.value)} autoFocus maxLength={200} placeholder="Frieren, One Piece…" className={INPUT} /></label>
        {anilist ? <Button type="submit" disabled={busy}>{busy ? "Looking…" : "Search AniList"}</Button> : null}
      </div>
      {anilist ? <p className="text-xs text-text-muted">Search looks up anime and manga on AniList. AniList gets the words you type and your internet address, as any website would.</p> : null}
      <FormError error={error} />
      {hits?.length === 0 ? <p className="text-sm text-text-secondary">AniList has nothing by that name. Try fewer words, or add it yourself below.</p> : null}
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
                  <div className="mt-2 flex flex-wrap gap-2">{([["planned", "Plan"], ["in_progress", hit.kind === "anime" ? "Watching" : "Reading"], ["completed", "Done"]] as const).map(([s, label]) => <button key={s} type="button" disabled={adding !== null} onClick={() => add(hit, s)} className={`${chip(false)} disabled:opacity-50`}>{label}</button>)}</div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm text-text-secondary">{anilist ? "Or add it yourself. What is it?" : "What is it?"}</legend>
        <div className="flex flex-wrap gap-2">{MEDIA_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{k}</button>)}</div>
      </fieldset>
      <div className="space-y-2">
        <Button type="button" variant="primary" size="lg" className="w-full sm:w-auto" disabled={saving || !!missing} aria-describedby="add-missing" onClick={byName}>{saving ? "Saving…" : "Add to your list"}</Button>
        <p id="add-missing" className="min-h-5 text-sm text-text-muted">{missing}</p>
      </div>
    </form>
  );
}

/** Read a public AniList profile, then bring over only what's ticked. */
export function ImportAnilist({ owned }: { owned: number[] }) {
  const { name, setName, entries, groups, chosen, lists, off, update, setUpdate, busy, error, done, read, save, toggleList, toggleTitle } = useImportAnilist();
  const [open, setOpen] = useState<string | null>(null);
  const have = new Set(owned);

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
              const items = entries.filter((e) => listKey(e) === g), [kind, status] = g.split(":");
              const on = items.filter((e) => !off.has(e.anilistId)).length;
              return (
                <li key={g} className="px-4 py-2">
                  <div className="flex items-center gap-3">
                    <label className="flex min-h-11 flex-1 items-center gap-3 text-sm"><input type="checkbox" checked={lists.has(g)} onChange={() => toggleList(g)} className="size-5" /><span className="flex-1 capitalize">{kind}: {STATUS_LABEL[status as Status].toLowerCase()}</span><span data-numeric className="text-xs text-text-muted">{lists.has(g) ? on : 0} of {items.length}</span></label>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(open === g ? null : g)} aria-expanded={open === g}>{open === g ? "Hide" : "Choose"}</Button>
                  </div>
                  {open === g ? (
                    <ul className="max-h-80 overflow-y-auto pb-2">
                      {items.map((e) => <li key={e.anilistId}><label className="flex min-h-11 items-center gap-3 pl-8 text-sm"><input type="checkbox" disabled={!lists.has(g)} checked={lists.has(g) && !off.has(e.anilistId)} onChange={() => toggleTitle(e.anilistId)} className="size-5" /><span className="min-w-0 flex-1 truncate">{e.title}</span>{have.has(e.anilistId) ? <span className="text-xs text-text-muted">have it</span> : null}</label></li>)}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {chosen.some((e) => have.has(e.anilistId)) ? <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} className="size-5" />Also update progress and status on ones I already have</label> : null}
          <Button type="button" variant="primary" size="lg" disabled={busy || !chosen.length} onClick={save}>{busy ? "Importing…" : `Import ${chosen.length}`}</Button>
        </>
      ) : null}
    </div>
  );
}

export type MediaRow = { id: string; kind: string; title: string; status: Status; progress: string | null; done: number; total: number | null; startedOn: string | null; finishedOn: string | null; rating: number | null; comment: string | null };

export function EditMedia({ item }: { item: MediaRow }) {
  const { status, setStatus, rating, setRating, progressInWords, error, pending, submit } = useEditMedia(item);
  return (
    <form className="mt-4 space-y-5" onSubmit={submit}>
      <fieldset><legend className="mb-2 text-sm text-text-secondary">List</legend><div className="flex flex-wrap gap-2">{MEDIA_STATUSES.map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={chip(status === s)}>{STATUS_LABEL[s]}</button>)}</div></fieldset>
      <fieldset><legend className="mb-2 text-sm text-text-secondary">Your score</legend><div className="grid grid-cols-5 gap-2 sm:grid-cols-10">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" aria-pressed={rating === n} onClick={() => setRating(rating === n ? null : n)} className={`h-11 rounded-lg border text-sm ${rating === n ? "border-accent bg-accent/15 font-semibold" : "border-border bg-surface-2 text-text-secondary"}`}>{n}</button>)}</div></fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-text-secondary">Watched or read<input name="done" type="number" inputMode="numeric" min={0} defaultValue={item.done} className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Out of<input name="total" type="number" inputMode="numeric" min={1} defaultValue={item.total ?? ""} placeholder="unknown" className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Started<input name="startedOn" type="date" defaultValue={item.startedOn ?? ""} className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Finished<input name="finishedOn" type="date" defaultValue={item.finishedOn ?? ""} className={INPUT} /></label>
      </div>
      {progressInWords ? <label className="block text-sm text-text-secondary">Progress<input name="progress" type="text" maxLength={60} defaultValue={item.progress ?? ""} className={INPUT} /></label> : null}
      <label className="block text-sm text-text-secondary">What did you think?<textarea name="comment" defaultValue={item.comment ?? ""} maxLength={4000} rows={5} className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-base text-text" /></label>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="lg" className="flex-1 sm:flex-none" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <ActButton icon="delete" url={`/api/media/${item.id}`} method="DELETE" goTo="/media" ask={`Delete “${item.title}”?`} preview={item.comment} aria-label={`Delete ${item.title}`}>Delete</ActButton>
      </div>
    </form>
  );
}
