"use client";

import { useState } from "react";
import { useAddMedia } from "@/components/media/use-add-media";
import { useEditMedia } from "@/components/media/use-edit-media";
import { listKey, useImportAnilist } from "@/components/media/use-import-anilist";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { chip } from "@/components/ui/chip";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { KIND_LABEL, KIND_ONE, MEDIA_KINDS, MEDIA_STATUSES, STATUS_LABEL, stepLabel, type MediaKind } from "@/lib/media-shared";

type Status = (typeof MEDIA_STATUSES)[number];

/** Type the title and say what it is, in any order. How far along you are is optional. */
export function AddMedia() {
  const { words, setWords, kind, setKind, done, setDone, total, setTotal, status, setStatus, missing, error, pending, add } = useAddMedia();
  const count = kind && stepLabel(kind);
  return (
    <form className="mt-4 space-y-6" onSubmit={add}>
      <label className="block text-sm text-text-secondary">Title<input value={words} onChange={(e) => setWords(e.target.value)} autoFocus maxLength={200} placeholder="Frieren, One Piece…" className={INPUT} /></label>
      <fieldset>
        <legend className="mb-2 text-sm text-text-secondary">What is it?</legend>
        <div className="flex flex-wrap gap-2">{MEDIA_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{KIND_ONE[k]}</button>)}</div>
      </fieldset>
      {count ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-text-secondary">{count}<input value={done} onChange={(e) => setDone(e.target.value)} type="number" inputMode="numeric" min={0} max={100_000} placeholder="0" className={INPUT} /></label>
          <label className="text-sm text-text-secondary">Out of<input value={total} onChange={(e) => setTotal(e.target.value)} type="number" inputMode="numeric" min={1} max={100_000} placeholder="unknown" className={INPUT} /></label>
        </div>
      ) : null}
      <StatusPick status={status} onPick={setStatus} />
      <FormError error={error} />
      <div className="space-y-2">
        <Button type="submit" variant="primary" size="lg" className="w-full sm:w-auto" disabled={pending || !!missing} aria-describedby="add-missing">{pending ? "Saving…" : "Add to your list"}</Button>
        <p id="add-missing" className="min-h-5 text-sm text-text-muted">{missing}</p>
      </div>
    </form>
  );
}

const StatusPick = ({ status, onPick }: { status: Status; onPick: (status: Status) => void }) => (
  <fieldset><legend className="mb-2 text-sm text-text-secondary">List</legend><div className="flex flex-wrap gap-2">{MEDIA_STATUSES.map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => onPick(s)} className={chip(status === s)}>{STATUS_LABEL[s]}</button>)}</div></fieldset>
);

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
      {done ? <p role="status" className="text-sm text-good">{done}</p> : null}
      {entries ? (
        <>
          <ul className="divide-y divide-border">
            {groups.map((g) => {
              const items = entries.filter((e) => listKey(e) === g), [kind, status] = g.split(":");
              const on = items.filter((e) => !off.has(e.anilistId)).length;
              return (
                <li key={g} className="py-1">
                  <div className="flex items-center gap-3">
                    <label className="flex flex-1 items-center gap-3 text-[0.9375rem]"><input type="checkbox" checked={lists.has(g)} onChange={() => toggleList(g)} /><span className="block flex-1">{KIND_LABEL[kind as MediaKind]}: {STATUS_LABEL[status as Status].toLowerCase()}</span><span data-numeric className="text-xs text-text-muted">{lists.has(g) ? on : 0} of {items.length}</span></label>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(open === g ? null : g)} aria-expanded={open === g}>{open === g ? "Hide" : "Choose"}</Button>
                  </div>
                  {open === g ? (
                    <ul className="max-h-80 overflow-y-auto pb-2">
                      {items.map((e) => <li key={e.anilistId}><label className="flex items-center gap-3 pl-8 text-sm"><input type="checkbox" disabled={!lists.has(g)} checked={lists.has(g) && !off.has(e.anilistId)} onChange={() => toggleTitle(e.anilistId)} /><span className="min-w-0 flex-1 truncate">{e.title}</span>{have.has(e.anilistId) ? <span className="text-xs text-text-muted">have it</span> : null}</label></li>)}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {chosen.some((e) => have.has(e.anilistId)) ? <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} />Also update progress and status on ones I already have</label> : null}
          <Button type="button" variant="primary" size="lg" disabled={busy || !chosen.length} onClick={save}>{busy ? "Importing…" : `Import ${chosen.length}`}</Button>
        </>
      ) : null}
    </div>
  );
}

export type MediaRow = { id: string; kind: MediaKind; title: string; status: Status; progress: string | null; done: number; total: number | null; startedOn: string | null; finishedOn: string | null; rating: number | null; comment: string | null };

export function EditMedia({ item }: { item: MediaRow }) {
  const { kind, setKind, status, setStatus, rating, setRating, error, pending, submit } = useEditMedia(item);
  const count = stepLabel(kind);
  return (
    <form className="mt-7 space-y-6" onSubmit={submit}>
      <StatusPick status={status} onPick={setStatus} />
      <fieldset><legend className="mb-2 text-sm text-text-secondary">Your score</legend><div className="grid grid-cols-5 gap-2 sm:grid-cols-10">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" aria-pressed={rating === n} onClick={() => setRating(rating === n ? null : n)} className={`h-11 rounded-card border text-sm ${rating === n ? "border-accent bg-accent/15 font-semibold" : "border-border bg-surface-2 text-text-secondary"}`}>{n}</button>)}</div></fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm text-text-secondary">What is it?<select value={kind} onChange={(e) => setKind(e.target.value as MediaKind)} className={INPUT}>{MEDIA_KINDS.map((k) => <option key={k} value={k}>{KIND_ONE[k]}</option>)}</select></label>
        {count ? <>
          <label className="text-sm text-text-secondary">{count}<input name="done" type="number" inputMode="numeric" min={0} defaultValue={item.done} className={INPUT} /></label>
          <label className="text-sm text-text-secondary">Out of<input name="total" type="number" inputMode="numeric" min={1} defaultValue={item.total ?? ""} placeholder="unknown" className={INPUT} /></label>
        </> : null}
        <label className="text-sm text-text-secondary">Started<input name="startedOn" type="date" defaultValue={item.startedOn ?? ""} className={INPUT} /></label>
        <label className="text-sm text-text-secondary">Finished<input name="finishedOn" type="date" defaultValue={item.finishedOn ?? ""} className={INPUT} /></label>
      </div>
      {count ? null : <label className="block text-sm text-text-secondary">Progress<input name="progress" type="text" maxLength={60} defaultValue={item.progress ?? ""} className={INPUT} /></label>}
      <label className="block text-sm text-text-secondary">What did you think?<textarea name="comment" defaultValue={item.comment ?? ""} maxLength={4000} rows={5} className="mt-1 w-full rounded-card border border-border bg-surface-2 p-3 text-base text-text" /></label>
      <FormError error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="lg" className="flex-1 sm:flex-none" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <ActButton icon="delete" url={`/api/media/${item.id}`} method="DELETE" goTo="/media" ask={`Delete “${item.title}”?`} preview={item.comment} aria-label={`Delete ${item.title}`}>Delete</ActButton>
      </div>
    </form>
  );
}
