"use client";

import { useState } from "react";
import { useEventPhotos } from "@/components/calendar/use-event-photos";
import { PhotoPicker } from "@/components/media-files/photo-picker";
import { PhotoViewer } from "@/components/media-files/photo-viewer";
import { confirmFirst } from "@/components/ui/confirm";

export function EventPhotos({ eventId, photos }: { eventId: string; photos: { id: string; fileId: string }[] }) {
  const { msg, busy, onPhoto, remove } = useEventPhotos(eventId);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="mt-6 space-y-2" aria-label="Photos">
      <h2 className="text-sm font-semibold text-text-secondary">Photos</h2>
      {photos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <div key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, resized on upload */}
              <button type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1}`} className="block w-full"><img src={`/api/files/${p.fileId}`} alt="Event photo" loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></button>
              <button type="button" aria-label="Delete photo" className="absolute top-1 right-1 grid size-11 place-items-center rounded bg-black/60 text-xs text-white" onClick={async () => { if (await confirmFirst("Delete this photo?")) void remove(p.id); }}>✕</button>
            </div>
          ))}
        </div>
      ) : null}
      {open !== null ? <PhotoViewer photos={photos} at={open} onClose={() => setOpen(null)} /> : null}
      <PhotoPicker busy={busy} onPhoto={onPhoto} />
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </section>
  );
}
