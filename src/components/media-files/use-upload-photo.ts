"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shrink } from "@/components/media-files/shrink";
import { uploadForm } from "@/lib/api-client";

/** A photo waiting to be saved, and its details. */
export function useUploadPhoto(today: string, last: string | null) {
  const router = useRouter();
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [date, setDate] = useState(today);
  const [series, setSeries] = useState(last ?? "");
  const [caption, setCaption] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);
  // The phone app must not shut itself down while a photo exists only on this page.
  useEffect(() => {
    document.documentElement.dataset.unsaved = shot ? "1" : "";
    return () => { document.documentElement.dataset.unsaved = ""; };
  }, [shot]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true); setMsg(null);
    try { const blob = await shrink(f); setShot({ blob, url: URL.createObjectURL(blob) }); } catch { setMsg("Couldn't read that image. Try another one."); }
    setBusy(false);
  }
  async function save() {
    if (!shot) return;
    setBusy(true); setMsg(null);
    const body = new FormData();
    body.set("file", shot.blob, "photo.jpg"); body.set("date", date); body.set("series", series); body.set("caption", caption);
    const res = await uploadForm("/api/photos", body); // one photo per day, so a repeat replaces rather than duplicates
    setBusy(false);
    if (!res.ok) return setMsg(res.error ?? "That didn't save. Your photo is still here, so try again.");
    setShot(null); setCaption(""); router.refresh();
  }

  return { shot, date, setDate, series, setSeries, caption, setCaption, msg, busy, onFile, save, retake: () => setShot(null) };
}
