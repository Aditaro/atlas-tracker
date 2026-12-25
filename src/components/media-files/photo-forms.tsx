"use client";

import { useEffect, useState } from "react";
import { PhotoPicker } from "@/components/media-files/photo-picker";
import { PhotoViewer } from "@/components/media-files/photo-viewer";
import { useUploadPhoto } from "@/components/media-files/use-upload-photo";
import { Button } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";

/** Take or choose, look at it, then save. Nothing is stored until you say so. */
export function UploadPhoto({ today, series, hasToday, last }: { today: string; series: string[]; hasToday: boolean; last: string | null }) {
  const { shot, date, setDate, series: seriesName, setSeries, caption, setCaption, msg, busy, onPhoto, save, retake } = useUploadPhoto(today, last);

  if (!shot) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">{hasToday ? "Today's photo is in. A new one replaces it." : "No photo yet today."}</p>
        <PhotoPicker busy={busy} onPhoto={onPhoto} />
        {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- not uploaded yet */}
      <img src={shot.url} alt="The photo you just took" className="mx-auto max-h-[55vh] rounded-lg" />
      <label className="block text-sm text-text-secondary">Caption<input className={INPUT} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} placeholder="Optional" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-text-secondary">Series<input list="photo-series" className={INPUT} value={seriesName} onChange={(e) => setSeries(e.target.value)} maxLength={60} placeholder="face, gym…" /></label>
        <label className="text-sm text-text-secondary">Day<input type="date" max={today} className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <datalist id="photo-series">{series.map((s) => <option key={s} value={s} />)}</datalist>
      {hasToday && date === today ? <p className="text-sm text-text-secondary">Saving replaces the photo you already have for today.</p> : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
      <div className="flex gap-2">
        <Button type="button" variant="primary" size="lg" className="flex-1" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save photo"}</Button>
        <Button type="button" size="lg" disabled={busy} onClick={retake}>Retake</Button>
      </div>
    </div>
  );
}

type DailyPhoto = { id: string; fileId: string; date: string; caption: string | null; series: string | null };

/** Every photo, newest first. Tap one to see it full size. */
export function PhotoGrid({ photos }: { photos: DailyPhoto[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((p, i) => <PhotoTile key={p.id} {...p} onOpen={() => setOpen(i)} />)}
      {open !== null ? <PhotoViewer photos={photos} at={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PhotoTile({ id, fileId, date, caption, series, onOpen }: DailyPhoto & { onOpen: () => void }) {
  const { act, error } = useAct();
  return (
    <figure className="overflow-hidden rounded-card border border-border bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, already resized on upload */}
      <button type="button" onClick={onOpen} aria-label={`Open photo from ${date}`} className="block w-full"><img src={`/api/files/${fileId}`} alt={caption || `Photo from ${date}`} loading="lazy" className="aspect-square w-full object-cover" /></button>
      <figcaption className="flex items-center justify-between gap-1 p-2 text-xs text-text-muted">
        <span>{date}{series ? ` · ${series}` : ""}</span>
        <button type="button" className="relative after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:text-critical" aria-label={`Delete photo from ${date}`} onClick={async () => { if (await confirmFirst("Delete this photo?")) void act(`/api/photos/${id}`, "DELETE"); }}>Delete</button>
      </figcaption>
      {error ? <p role="alert" className="px-2 pb-2 text-xs text-critical">Couldn&apos;t delete.</p> : null}
    </figure>
  );
}

/** Oldest → newest at a steady pace. Reduced-motion users get a manual scrubber instead of autoplay. */
export function Timelapse({ frames }: { frames: { fileId: string; date: string }[] }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((n) => (n + 1 >= frames.length ? (setPlaying(false), n) : n + 1)), 250);
    return () => clearInterval(t);
  }, [playing, frames.length]);
  if (frames.length < 2) return <p className="text-sm text-text-muted">Two or more photos in a series make a timelapse.</p>;
  const f = frames[Math.min(i, frames.length - 1)];
  return (
    <div className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/files/${f.fileId}`} alt={`Photo from ${f.date}`} className="mx-auto aspect-square w-full max-w-sm rounded-card object-cover" />
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={() => { if (i + 1 >= frames.length) setI(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play"}</Button>
        <input type="range" min={0} max={frames.length - 1} value={i} onChange={(e) => { setPlaying(false); setI(+e.target.value); }} className="flex-1" aria-label="Scrub timelapse" />
        <span className="text-xs text-text-muted tabular-nums">{f.date}</span>
      </div>
    </div>
  );
}
