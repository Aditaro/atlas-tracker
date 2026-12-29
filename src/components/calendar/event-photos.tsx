"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useEventPhotos } from "@/components/calendar/use-event-photos";
import { PhotoPicker } from "@/components/media-files/photo-picker";
import { PhotoViewer } from "@/components/media-files/photo-viewer";
import { CardHeader } from "@/components/ui/card";
import { confirmFirst } from "@/components/ui/confirm";

export function EventPhotos({ eventId, photos }: { eventId: string; photos: { id: string; fileId: string }[] }) {
  const { list, msg, sending, onPhoto, remove } = useEventPhotos(eventId, photos);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="panels mt-4"><section className="space-y-2" aria-label="Photos">
      <CardHeader title="Photos" />
      {list.length || sending ? (
        <div className="grid grid-cols-3 gap-2">
          {list.map((p, i) => (
            <div key={p.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, resized on upload */}
              <button type="button" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1}`} className="block w-full"><img src={p.src ?? `/api/files/${p.fileId}`} alt="Event photo" loading={p.src ? "eager" : "lazy"} className="aspect-square w-full rounded-lg object-cover" /></button>
              {p.waiting ? null : <button type="button" aria-label={`Delete photo ${i + 1}`} className="absolute top-1 right-1 grid size-11 place-items-center rounded-lg bg-black/60 text-white" onClick={async () => { if (await confirmFirst(`Delete photo ${i + 1} of this event?`)) void remove(p.id); }}><Trash2 className="size-[1.125rem]" aria-hidden /></button>}
            </div>
          ))}
          {/* eslint-disable-next-line @next/next/no-img-element -- not uploaded yet */}
          {sending ? <div className="relative"><img src={sending} alt="The photo you just took" className="aspect-square w-full rounded-lg object-cover opacity-60" /><span role="status" className="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/60 py-1 text-center text-xs text-white">Saving…</span></div> : null}
        </div>
      ) : null}
      {open !== null ? <PhotoViewer photos={list} at={open} onClose={() => setOpen(null)} /> : null}
      <PhotoPicker busy={!!sending} onPhoto={onPhoto} />
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
    </section></div>
  );
}
