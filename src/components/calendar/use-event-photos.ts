"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { shrink } from "@/components/media-files/shrink";
import { jsonRequest, uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";

/** Adding a photo to an event, and taking one off. */
export function useEventPhotos(eventId: string) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const body = new FormData();
      body.set("id", newId());
      body.set("file", await shrink(f), "photo.jpg");
      const res = await uploadForm(`/api/events/${eventId}/photos`, body);
      if (!res.ok) return setMsg(res.error ?? "Upload failed");
      setMsg(null); router.refresh();
    } catch { setMsg("Couldn't read that image."); }
  }
  async function remove(photoId: string) {
    const res = await jsonRequest(`/api/events/${eventId}/photos/${photoId}`, "DELETE");
    if (res.ok) router.refresh(); else setMsg("Couldn't delete.");
  }

  return { msg, onFile, remove };
}
