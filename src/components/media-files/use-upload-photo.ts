"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useJustSaved } from "@/components/media-files/use-just-saved";
import { usePhoto } from "@/components/media-files/use-photo";
import { uploadForm } from "@/lib/api-client";

export type DailyPhoto = { id: string; fileId: string; date: string; caption: string | null; series: string | null };

/** A photo waiting to be saved, its details, and the photos it joins. */
export function useUploadPhoto({ today, last, photos, filter }: { today: string; last: string | null; photos: DailyPhoto[]; filter?: string }) {
  const router = useRouter();
  const { list, add } = useJustSaved(photos);
  const { shot, small, clear, msg, setMsg, onPhoto } = usePhoto();
  const [date, setDate] = useState(today);
  const [series, setSeries] = useState(last ?? "");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!shot || busy) return;
    setBusy(true); setMsg(null);
    const blob = await small();
    if (!blob) return setBusy(false); // usePhoto has said why
    const body = new FormData();
    body.set("file", blob, "photo.jpg"); body.set("date", date); body.set("series", series); body.set("caption", caption);
    const res = await uploadForm("/api/photos", body); // one photo per day, so a repeat replaces rather than duplicates
    setBusy(false);
    if (!res.ok) return setMsg(res.error ?? "That didn't save. Your photo is still here, so try again.");
    if (res.body?.id) add({ id: res.body.id, fileId: res.body.fileId, date, series: series.trim() || null, caption: caption.trim() || null }, blob);
    clear(); setCaption(""); router.refresh();
  }

  return {
    shot, date, setDate, series, setSeries, caption, setCaption, msg, busy, onPhoto, save, retake: clear,
    shown: filter ? list.filter((p) => p.series === filter) : list,
    savedToday: list.some((p) => p.date === today),
  };
}
