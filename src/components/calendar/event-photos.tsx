"use client";

import { useEventPhotos } from "@/components/calendar/use-event-photos";
import { confirmFirst } from "@/components/ui/confirm";

export function EventPhotos({ eventId, photos }: { eventId: string; photos: { id: string; fileId: string }[] }) {
  const { msg, onFile, remove } = useEventPhotos(eventId);
  return (
    <section className="mt-6 space-y-2" aria-label="Photos">
      <h2 className="text-sm font-semibold text-text-secondary">Photos</h2>
      {photos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <div key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, resized on upload */}
              <img src={`/api/files/${p.fileId}`} alt="Event photo" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
              <button type="button" aria-label="Delete photo" className="absolute top-1 right-1 grid size-11 place-items-center rounded bg-black/60 text-xs text-white" onClick={async () => { if (await confirmFirst("Delete this photo?")) void remove(p.id); }}>✕</button>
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
