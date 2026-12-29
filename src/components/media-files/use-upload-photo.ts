"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCamera } from "@/components/media-files/use-camera";
import { useJustSaved } from "@/components/media-files/use-just-saved";
import { usePhoto } from "@/components/media-files/use-photo";
import { uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { photoSets, sameSet, type DailyPhoto } from "@/lib/photo-sets";

/** Where a photo goes: a set you have, a new one by the name in `series`, or Candid. */
export type Target = { kind: "set" | "new" | "candid"; series: string };

/** Your sets and candid photos, and the photo waiting to join them. `open` is the set being looked at. */
export function useUploadPhoto({ today, photos, open }: { today: string; photos: DailyPhoto[]; open?: string }) {
  const router = useRouter();
  const { list, add } = useJustSaved(photos);
  const photo = usePhoto();
  const [id, setId] = useState("");
  const [to, setTo] = useState<Target | null>(null);
  const [date, setDate] = useState(today);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const { shot, small, clear, msg, setMsg } = photo;

  const sets = photoSets(list, today);
  const opened = open === undefined ? undefined : sets.find((s) => sameSet(s.name, open));
  /** One id for this photo however often it is sent, so trying again can't keep it twice. */
  const onPhoto = (f: File) => { setId(newId()); setDate(today); setCaption(""); photo.onPhoto(f); }; // today as it is now, not as it was when the page opened
  const camera = useCamera(onPhoto);

  /** From the buttons that don't say where: the set you are in, your only set if it needs today's, or else you are asked. */
  function onAnyPhoto(f: File) {
    if (open !== undefined) setTo({ kind: opened ? "set" : "new", series: opened?.name ?? open });
    else if (!sets.length) setTo({ kind: "new", series: "" });
    else setTo(sets.length === 1 && !sets[0].hasToday ? { kind: "set", series: sets[0].name } : null);
    onPhoto(f);
  }

  async function save() {
    if (!shot || !to || busy) return;
    setBusy(true); setMsg(null);
    const blob = await small();
    if (!blob) return setBusy(false); // usePhoto has said why
    const candid = to.kind === "candid", series = candid ? "" : to.series.trim();
    const body = new FormData();
    body.set("id", id); body.set("file", blob, "photo.jpg"); body.set("date", date); body.set("candid", String(candid)); body.set("series", series); body.set("caption", caption);
    const res = await uploadForm("/api/photos", body);
    setBusy(false);
    if (!res.ok) return setMsg(res.error ?? "That didn't save. Your photo is still here, so try again.");
    if (res.body?.id) add({ id: res.body.id, fileId: res.body.fileId, date, candid, series: series || null, caption: caption.trim() || null }, blob);
    clear(); router.refresh();
  }

  return {
    shot, to, setTo, date, setDate, caption, setCaption, msg, busy, onPhoto, onAnyPhoto, save, retake: clear, camera, sets, opened,
    candid: list.filter((p) => p.candid),
    /** The set whose photo for that day this one would replace. */
    replaces: to && to.kind !== "candid" ? sets.find((s) => sameSet(s.name, to.series) && s.photos.some((p) => p.date === date)) : undefined,
  };
}
export type Upload = ReturnType<typeof useUploadPhoto>;
