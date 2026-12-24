"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";
import { uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";

export function Recorder({ today }: { today: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "recording" | "review">("idle");
  const [secs, setSecs] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  /** One id per recording, so pressing Save again can only ever store it once. */
  const id = useRef("");
  const [saving, setSaving] = useState(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  // The phone app must not shut itself down while a recording exists only on this page.
  useEffect(() => {
    document.documentElement.dataset.unsaved = state === "idle" ? "" : "1";
    return () => { document.documentElement.dataset.unsaved = ""; };
  }, [state]);
  // Leaving the page mid-recording must release the microphone.
  useEffect(() => () => { if (rec.current?.state === "recording") rec.current.stop(); }, []);
  useEffect(() => {
    if (state !== "recording") return;
    const t = setInterval(() => setSecs(Math.round((Date.now() - started.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [state]);

  async function start() {
    setMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const b = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        id.current = newId();
        setBlob(b); setUrl(URL.createObjectURL(b)); setSecs(Math.round((Date.now() - started.current) / 1000)); setState("review");
      };
      rec.current = r; started.current = Date.now(); setSecs(0); r.start(); setState("recording");
    } catch {
      setMsg("Couldn't use the microphone. Allow access for this site and try again.");
    }
  }
  async function save() {
    if (!blob || saving) return;
    setSaving(true);
    const body = new FormData();
    body.set("id", id.current); body.set("file", blob, "note"); body.set("date", today); body.set("durationSeconds", String(secs)); body.set("title", title); body.set("tags", tags);
    const res = await uploadForm("/api/voice-notes", body);
    setSaving(false);
    if (!res.ok) return setMsg(res.error ?? "Couldn't save the recording. It is still here, so try again.");
    setState("idle"); setBlob(null); setUrl(null); setTitle(""); setTags(""); setMsg(null); router.refresh();
  }
  return (
    <div className="space-y-3">
      {state === "idle" ? <Button type="button" variant="primary" onClick={start}>Record</Button> : null}
      {state === "recording" ? (
        <div className="flex items-center gap-3"><span className="font-display text-3xl tabular-nums" role="timer">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span><Button type="button" variant="danger" onClick={() => rec.current?.stop()}>Stop</Button></div>
      ) : null}
      {state === "review" && url ? (
        <div className="space-y-2">
          <audio controls src={url} className="w-full" />
          <label className="block text-sm">Title (optional)<input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></label>
          <label className="block text-sm">Tags (comma separated)<input className={INPUT} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="gym, idea, rant" /></label>
          <div className="flex gap-2"><Button type="button" variant="primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" onClick={() => { setState("idle"); setBlob(null); setUrl(null); }}>Discard</Button></div>
        </div>
      ) : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </div>
  );
}

export function VoiceItem({ note }: { note: { id: string; fileId: string; date: string; title: string | null; note: string | null; tags: string[]; durationSeconds: number | null; promotedIdeaId: string | null; promotedNoteId: string | null } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function call(url: string, method: string, body?: unknown) {
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    if (!res?.ok) { setMsg((await res?.json().catch(() => null))?.error ?? "That didn't work."); return false; }
    setMsg(null); router.refresh(); return true;
  }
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
        {note.promotedIdeaId ? <span className="self-center text-xs text-text-muted">Now an idea</span> : <Button type="button" size="sm" variant="ghost" onClick={() => call(`/api/voice-notes/${note.id}/promote`, "POST")}>Make it an idea</Button>}
        {note.promotedNoteId ? <a href={`/notes/${note.promotedNoteId}`} className="self-center text-xs text-text-muted underline">In your journal</a> : !note.title && !note.note ? null : <Button type="button" size="sm" variant="ghost" onClick={() => call(`/api/voice-notes/${note.id}/journal`, "POST")}>Add to journal</Button>}
        <Button type="button" size="sm" variant="ghost" onClick={() => { if (confirm("Delete this recording?")) void call(`/api/voice-notes/${note.id}`, "DELETE"); }}>Delete</Button>
      </div>
      {open ? (
        <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await call(`/api/voice-notes/${note.id}`, "PATCH", { title: String(f.get("title")).trim() || null, note: String(f.get("note")).trim() || null, tags: String(f.get("tags")) })) setOpen(false); }}>
          <label className="block text-sm">Title<input name="title" defaultValue={note.title ?? ""} className={INPUT} maxLength={200} /></label>
          <label className="block text-sm">Tags<input name="tags" defaultValue={note.tags.join(", ")} className={INPUT} /></label>
          <label className="block text-sm">What was said (type it if you want it searchable)<textarea name="note" defaultValue={note.note ?? ""} rows={4} maxLength={10000} className="mt-1 w-full rounded-lg border border-border bg-surface-2 p-3 text-sm" /></label>
          <Button type="submit" size="sm" variant="primary">Save</Button>
        </form>
      ) : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </li>
  );
}
