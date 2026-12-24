"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";

/** Recording from the microphone, listening back, and saving. */
export function useRecorder(today: string) {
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
  const stop = () => rec.current?.stop();
  const discard = () => { setState("idle"); setBlob(null); setUrl(null); };
  async function save() {
    if (!blob || saving) return;
    setSaving(true);
    const body = new FormData();
    body.set("id", id.current); body.set("file", blob, "note"); body.set("date", today); body.set("durationSeconds", String(secs)); body.set("title", title); body.set("tags", tags);
    const res = await uploadForm("/api/voice-notes", body);
    setSaving(false);
    if (!res.ok) return setMsg(res.error ?? "Couldn't save the recording. It is still here, so try again.");
    discard(); setTitle(""); setTags(""); setMsg(null); router.refresh();
  }

  return { state, secs, url, title, setTitle, tags, setTags, msg, saving, start, stop, discard, save };
}
