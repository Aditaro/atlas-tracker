"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { shrink } from "@/components/media-files/shrink";
import { usePhoto } from "@/components/media-files/use-photo";
import { useAct } from "@/components/ui/use-act";
import { uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { readEntry } from "@/lib/lists-shared";

/** Start a list, or rename one, and go to it. */
export function useListForm(initial?: { id: string; name: string }) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const [id] = useState(() => initial?.id ?? newId());
  const [name, setName] = useState(initial?.name ?? "");
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const open = () => (initial ? router.replace(`/notes/lists/${id}`) : router.push(`/notes/lists/${id}`));
    void act(initial ? `/api/lists/${id}` : "/api/lists", initial ? "PATCH" : "POST", initial ? { name } : { id, name }, open);
  }
  return { name, setName, error, pending, submit };
}

export function useAddItem(listId: string) {
  const router = useRouter();
  const photo = usePhoto();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [id, setId] = useState(newId); // kept until it saves, so a retry adds one
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true); photo.setMsg(null);
    const body = new FormData();
    body.set("id", id); body.set("text", text); body.set("note", note);
    if (photo.shot) {
      const small = await photo.small();
      if (!small) { inFlight.current = false; return setSaving(false); } // usePhoto has said why
      body.set("file", small, "photo.jpg");
    }
    const res = await uploadForm(`/api/lists/${listId}/items`, body);
    inFlight.current = false;
    setSaving(false);
    if (!res.ok) return photo.setMsg(res.error ?? "That didn't save. Try again.");
    setText(""); setNote(""); photo.clear(); setId(newId()); router.refresh();
  }
  return { text, setText, note, setNote, photo, saving, visiting: saving && Boolean(readEntry(text).url), submit };
}

export function useItemForm(listId: string, item: { id: string; title: string; url: string | null; note: string | null }) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const [values, setValues] = useState({ title: item.title, url: item.url ?? "", note: item.note ?? "" });
  function submit(event: React.FormEvent) {
    event.preventDefault();
    void act(`/api/lists/${listId}/items/${item.id}`, "PATCH", values, () => router.replace(`/notes/lists/${listId}`));
  }
  return { values, set: (key: keyof typeof values, value: string) => setValues((v) => ({ ...v, [key]: value })), error, pending, submit };
}

/** A new picture for an item is saved as soon as it is chosen. */
export function useItemPhoto(url: string) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onPhoto(f: File) {
    setBusy(true); setMsg(null);
    try {
      const body = new FormData();
      body.set("file", await shrink(f), "photo.jpg");
      const res = await uploadForm(url, body);
      if (res.ok) router.refresh(); else setMsg(res.error ?? "That didn't save. Try again.");
    } catch { setMsg("Couldn't read that image. Try another one."); }
    setBusy(false);
  }
  return { msg, busy, onPhoto };
}
