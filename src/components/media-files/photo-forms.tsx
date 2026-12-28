"use client";

import { useEffect, useState } from "react";
import { PhotoPicker } from "@/components/media-files/photo-picker";
import { PhotoViewer, when } from "@/components/media-files/photo-viewer";
import { useUploadPhoto, type DailyPhoto } from "@/components/media-files/use-upload-photo";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";
import { Suggest } from "@/components/ui/suggest";

/** The box to add one and the grid it lands in, together so a new photo is there at once. `children` go between them. */
export function DailyPhotos({ today, series, last, hasToday, photos, filter, children }: { today: string; series: string[]; last: string | null; hasToday: boolean; photos: DailyPhoto[]; filter?: string; children: React.ReactNode }) {
  const upload = useUploadPhoto({ today, last, photos, filter });
  return (
    <>
      <Card className="mt-4"><UploadPhoto today={today} series={series} hasToday={hasToday || upload.savedToday} upload={upload} /></Card>
      {children}
      {upload.shown.length ? <PhotoGrid photos={upload.shown} /> : <p className="py-8 text-center text-sm text-text-muted">No photos yet.</p>}
    </>
  );
}

/** Take or choose, look at it, then save. Nothing is stored until you say so. */
function UploadPhoto({ today, series, hasToday, upload }: { today: string; series: string[]; hasToday: boolean; upload: ReturnType<typeof useUploadPhoto> }) {
  const { shot, date, setDate, series: seriesName, setSeries, caption, setCaption, msg, busy, onPhoto, save, retake } = upload;

  if (!shot) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">{hasToday ? "Today's photo is in. A new one replaces it." : "No photo yet today."}</p>
        <PhotoPicker busy={false} onPhoto={onPhoto} />
        {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- not uploaded yet */}
      <img src={shot.url} alt="The photo you just took" className="mx-auto max-h-[55vh] rounded-lg" />
      <p role="status" className="-mt-2 min-h-4 text-center text-xs text-text-muted">{shot.ready ? "" : "Getting it ready…"}</p>
      <label className="block text-sm text-text-secondary">Caption<input className={INPUT} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} placeholder="Optional" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm text-text-secondary">Series<input className={INPUT} value={seriesName} onChange={(e) => setSeries(e.target.value)} maxLength={60} placeholder="face, gym…" /></label>
        <label className="text-sm text-text-secondary">Day<input type="date" max={today} className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <Suggest label="Your series" items={series} value={seriesName} onPick={setSeries} />
      {hasToday && date === today ? <p className="text-sm text-text-secondary">Saving replaces the photo you already have for today.</p> : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
      <div className="flex gap-2">
        <Button type="button" variant="primary" size="lg" className="flex-1" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save photo"}</Button>
        <Button type="button" size="lg" disabled={busy} onClick={retake}>Retake</Button>
      </div>
    </div>
  );
}

type GridPhoto = DailyPhoto & { src?: string; waiting: boolean };

/** Every photo, newest first. Tap one to see it full size. */
function PhotoGrid({ photos }: { photos: GridPhoto[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((p, i) => <PhotoTile key={p.id} {...p} onOpen={() => setOpen(i)} />)}
      {open !== null ? <PhotoViewer photos={photos} at={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PhotoTile({ id, fileId, date, caption, series, src, waiting, onOpen }: GridPhoto & { onOpen: () => void }) {
  return (
    <figure className="overflow-hidden rounded-card border border-border bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, already resized on upload */}
      <button type="button" onClick={onOpen} aria-label={`Open photo from ${date}`} className="block w-full"><img src={src ?? `/api/files/${fileId}`} alt={caption || `Photo from ${date}`} loading={src ? "eager" : "lazy"} className="aspect-square w-full object-cover" /></button>
      <figcaption className="flex min-h-11 items-center justify-between gap-1 pl-2 text-xs text-text-muted">
        <span className="min-w-0 break-words">{date}{series ? ` · ${series}` : ""}</span>
        {waiting ? null : <ActButton icon="delete" url={`/api/photos/${id}`} method="DELETE" ask={`Delete the photo from ${when(date)}?`} preview={caption} aria-label={`Delete photo from ${date}`}>Delete</ActButton>}
      </figcaption>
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
