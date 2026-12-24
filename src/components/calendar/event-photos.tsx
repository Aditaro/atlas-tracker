"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadForm } from "@/lib/api-client";
import { newId } from "@/lib/ids";

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
}

export function EventPhotos({ eventId, photos }: { eventId: string; photos: { id: string; fileId: string }[] }) {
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
  return (
    <section className="mt-6 space-y-2" aria-label="Photos">
      <h2 className="text-sm font-semibold text-text-secondary">Photos</h2>
      {photos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <div key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, resized on upload */}
              <img src={`/api/files/${p.fileId}`} alt="Event photo" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
              <button type="button" aria-label="Delete photo" className="absolute top-1 right-1 grid size-11 place-items-center rounded bg-black/60 text-xs text-white" onClick={async () => {
                if (!confirm("Delete this photo?")) return;
                const res = await fetch(`/api/events/${eventId}/photos/${p.id}`, { method: "DELETE" }).catch(() => null);
                if (res?.ok) router.refresh(); else setMsg("Couldn't delete.");
              }}>✕</button>
            </div>
          ))}
        </div>
      ) : null}
      <label className="block text-sm text-text-secondary">Add a photo
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="mt-1 block w-full text-sm" />
      </label>
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </section>
  );
}
