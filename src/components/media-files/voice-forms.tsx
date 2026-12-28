"use client";

import { useState } from "react";
import { useRecorder } from "@/components/media-files/use-recorder";
import { useVoiceItem } from "@/components/media-files/use-voice-item";
import { Button } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";

export function Recorder({ today }: { today: string }) {
  const { state, secs, url, title, setTitle, tags, setTags, msg, saving, start, stop, discard, save } = useRecorder(today);
  return (
    <div className="space-y-3">
      {state === "idle" ? <Button type="button" variant="primary" onClick={start}>Record</Button> : null}
      {state === "recording" ? (
        <div className="flex items-center gap-3"><span className="font-display text-3xl tabular-nums" role="timer">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span><Button type="button" variant="danger" onClick={stop}>Stop</Button></div>
      ) : null}
      {state === "review" && url ? (
        <div className="space-y-2">
          <audio controls src={url} className="w-full" />
          <label className="block text-sm">Title (optional)<input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></label>
          <label className="block text-sm">Tags (comma separated)<input className={INPUT} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="gym, idea, rant" /></label>
          <div className="flex gap-2"><Button type="button" variant="primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" onClick={discard}>Discard</Button></div>
        </div>
      ) : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </div>
  );
}

export function VoiceItem({ note }: { note: { id: string; fileId: string; date: string; title: string | null; note: string | null; tags: string[]; durationSeconds: number | null; promotedIdeaId: string | null; promotedNoteId: string | null } }) {
  const [open, setOpen] = useState(false);
  const { msg, pending, makeIdea, addToJournal, remove, save } = useVoiceItem(note.id);
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <strong>{note.title ?? "Untitled"}</strong>
        <span className="text-xs text-text-muted">{note.date}{note.durationSeconds ? ` · ${Math.floor(note.durationSeconds / 60)}:${String(note.durationSeconds % 60).padStart(2, "0")}` : ""}</span>
      </div>
      <audio controls preload="none" src={`/api/files/${note.fileId}`} className="w-full" />
      {note.tags.length ? <p className="text-xs text-text-muted">{note.tags.map((t) => `#${t}`).join(" ")}</p> : null}
      {note.note ? <p className="text-sm whitespace-pre-wrap text-text-secondary">{note.note}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(!open)}>{open ? "Close" : "Edit"}</Button>
        {note.promotedIdeaId ? <span className="self-center text-xs text-text-muted">Now an idea</span> : <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={makeIdea}>Make it an idea</Button>}
        {note.promotedNoteId ? <a href={`/notes/${note.promotedNoteId}`} className="self-center text-xs text-text-muted underline">In your journal</a> : !note.title && !note.note ? null : <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={addToJournal}>Add to journal</Button>}
        <Button type="button" size="sm" variant="ghost" disabled={pending} aria-label={`Delete ${note.title ?? "this recording"}`} onClick={async () => { if (await confirmFirst(note.title ? `Delete “${note.title}”?` : `Delete the recording from ${note.date}?`, "Delete", note.note)) void remove(); }}>Delete</Button>
      </div>
      {open ? (
        <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await save(new FormData(e.currentTarget))) setOpen(false); }}>
          <label className="block text-sm">Title<input name="title" defaultValue={note.title ?? ""} className={INPUT} maxLength={200} /></label>
          <label className="block text-sm">Tags<input name="tags" defaultValue={note.tags.join(", ")} className={INPUT} /></label>
          <label className="block text-sm">What was said (type it if you want it searchable)<textarea name="note" defaultValue={note.note ?? ""} rows={4} maxLength={10000} className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-sm" /></label>
          <Button type="submit" size="sm" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </form>
      ) : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </li>
  );
}
