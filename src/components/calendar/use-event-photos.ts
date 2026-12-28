"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shrink } from "@/components/media-files/shrink";
import { useJustSaved } from "@/components/media-files/use-just-saved";
import { jsonRequest, uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";

/** Adding a photo to an event, and taking one off. */
export function useEventPhotos(eventId: string, photos: { id: string; fileId: string }[]) {
  const router = useRouter();
  const { list, add } = useJustSaved(photos);
  const [msg, setMsg] = useState<string | null>(null);
  /** The photo on its way, as it came from the camera. */
  const [sending, setSending] = useState<string | null>(null);
  useEffect(() => () => { if (sending) URL.revokeObjectURL(sending); }, [sending]);

  async function onPhoto(f: File) {
    setSending(URL.createObjectURL(f)); setMsg(null);
    try {
      const id = newId(), small = await shrink(f);
      const body = new FormData();
      body.set("id", id);
      body.set("file", small, "photo.jpg");
      const res = await uploadForm(`/api/events/${eventId}/photos`, body);
      if (!res.ok) return setMsg(res.error ?? "That didn't save. Try again.");
      add({ id, fileId: id }, small); // its real file id comes with the refresh; until then it is drawn from memory
      router.refresh();
    } catch { setMsg("Couldn't read that image. Try another one."); } finally { setSending(null); }
  }
  async function remove(photoId: string) {
    const res = await jsonRequest(`/api/events/${eventId}/photos/${photoId}`, "DELETE");
    if (res.ok) router.refresh(); else setMsg("Couldn't delete.");
  }

  return { list, msg, sending, onPhoto, remove };
}
