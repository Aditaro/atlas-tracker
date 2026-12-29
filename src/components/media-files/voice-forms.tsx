"use client";

import { useState } from "react";
import { Mic, Pencil, Square, Trash2 } from "lucide-react";
import { useRecorder } from "@/components/media-files/use-recorder";
import { useVoiceItem } from "@/components/media-files/use-voice-item";
import { DayOf } from "@/components/mind/by-month";
import { Button } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";
import { shortDate } from "@/lib/dates";

export function Recorder({ today }: { today: string }) {
  const { state, secs, url, title, setTitle, tags, setTags, msg, saving, start, stop, discard, save } = useRecorder(today);
  return (
    <div>
      {state === "idle" ? (
        <div className="flex flex-col items-center gap-4 py-3 text-center">
          <button type="button" onClick={start} className="press grid size-28 place-items-center rounded-full bg-accent font-semibold text-accent-ink"><span><Mic className="mx-auto mb-1 size-9" strokeWidth={1.75} aria-hidden />Record</span></button>
          <p className="max-w-[34ch] text-[0.8125rem] text-pretty text-text-secondary">Nothing is transcribed. You can turn a recording into an idea yourself.</p>
        </div>
      ) : null}
      {state === "recording" ? (
        <div className="flex flex-col items-center gap-5 py-3">
          <span className="font-display text-7xl leading-none font-bold tabular-nums" role="timer">{clock(secs)}</span>
          <Button type="button" variant="danger" size="lg" className="w-full" onClick={stop}><Square className="size-4" fill="currentColor" aria-hidden />Stop</Button>
        </div>
      ) : null}
      {state === "review" && url ? (
        <div className="space-y-3">
          <audio controls src={url} className="w-full" />
          <label className="block text-sm text-text-secondary">Title (optional)<input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></label>
          <label className="block text-sm text-text-secondary">Tags (comma separated)<input className={INPUT} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="gym, idea, rant" /></label>
          <div className="flex gap-2"><Button type="button" variant="primary" size="lg" className="flex-1" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" size="lg" onClick={discard}>Discard</Button></div>
        </div>
      ) : null}
      {msg ? <p role="alert" className="mt-3 text-center text-sm text-critical">{msg}</p> : null}
    </div>
  );
}

const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

export function VoiceItem({ note }: { note: { id: string; fileId: string; date: string; title: string | null; note: string | null; tags: string[]; durationSeconds: number | null; promotedIdeaId: string | null; promotedNoteId: string | null } }) {
  const [open, setOpen] = useState(false);
  const { msg, pending, makeIdea, addToJournal, remove, save } = useVoiceItem(note.id);
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <DayOf date={note.date} />
        <div className="min-w-0 flex-1">
          <strong className="block text-[0.9375rem] leading-5 font-medium break-words">{note.title ?? "Untitled"}</strong>
          <span data-numeric className="block text-[0.8125rem] text-text-muted">{note.durationSeconds ? clock(note.durationSeconds) : ""}{note.tags.length ? ` ${note.tags.map((t) => `#${t}`).join(" ")}` : ""}</span>
        </div>
        <Button type="button" size="icon" variant="ghost" aria-expanded={open} aria-label={`Edit ${note.title ?? "this recording"}`} onClick={() => setOpen(!open)}><Pencil className="size-[1.125rem]" aria-hidden /></Button>
        <Button type="button" size="icon" variant="ghost" className="-ml-3 hover:text-critical" disabled={pending} aria-label={`Delete ${note.title ?? "this recording"}`} onClick={async () => { if (await confirmFirst(note.title ? `Delete “${note.title}”?` : `Delete the recording from ${shortDate(note.date)}?`, "Delete", note.note)) void remove(); }}><Trash2 className="size-[1.125rem]" aria-hidden /></Button>
      </div>
      <audio controls preload="none" src={`/api/files/${note.fileId}`} className="mt-1 h-11 w-full" />
      {note.note ? <p className="mt-2 text-[0.9375rem] break-words whitespace-pre-wrap text-text-secondary">{note.note}</p> : null}
      <div className="mt-1 -ml-3 flex flex-wrap items-center gap-x-2">
        {note.promotedIdeaId ? <span className="px-3 text-[0.8125rem] text-text-muted">Now an idea</span> : <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={makeIdea}>Make it an idea</Button>}
        {note.promotedNoteId ? <a href={`/notes/${note.promotedNoteId}`} className="inline-flex min-h-11 items-center px-3 text-[0.8125rem] text-accent">In your journal</a> : !note.title && !note.note ? null : <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={addToJournal}>Add to journal</Button>}
      </div>
      {open ? (
        <form className="mt-2 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await save(new FormData(e.currentTarget))) setOpen(false); }}>
          <label className="block text-sm text-text-secondary">Title<input name="title" defaultValue={note.title ?? ""} className={INPUT} maxLength={200} /></label>
          <label className="block text-sm text-text-secondary">Tags<input name="tags" defaultValue={note.tags.join(", ")} className={INPUT} /></label>
          <label className="block text-sm text-text-secondary">What was said (type it if you want it searchable)<textarea name="note" defaultValue={note.note ?? ""} rows={4} maxLength={10000} className={`${INPUT} h-auto py-2`} /></label>
          <div className="flex gap-2"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Close</Button></div>
        </form>
      ) : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </li>
  );
}
