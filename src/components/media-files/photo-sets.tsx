"use client";

import { CountUp } from "@/components/ui/count-up";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Camera, Check, Plus } from "lucide-react";
import { PhotoInput, PhotoPicker } from "@/components/media-files/photo-picker";
import { PhotoViewer, when } from "@/components/media-files/photo-viewer";
import type { Target, Upload } from "@/components/media-files/use-upload-photo";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { diffDays, monthLabel, shortDate } from "@/lib/dates";
import type { DailyPhoto } from "@/lib/photo-sets";

type Shown = DailyPhoto & { src?: string; waiting: boolean };
const PICTURE = "w-full rounded-card object-cover outline-1 -outline-offset-1 outline-text/15";
const many = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** Every set as a cover, then the candid ones. */
export function PhotoHome({ upload }: { upload: Upload }) {
  const { sets, candid } = upload, done = sets.filter((s) => s.hasToday).length;
  return (
    <>
      <Card className="cut-card mt-3 space-y-3 p-5">
        {sets.length > 1
          ? <p className="font-display text-2xl leading-tight font-bold"><span data-numeric className="text-4xl">{done}</span> of {sets.length} in today</p>
          : <p className="text-[0.9375rem] text-text-secondary">{done ? "Today's photo is in." : "No photo yet today."}</p>}
        <AnyPhoto upload={upload} />
      </Card>
      {sets.length || candid.length ? (
        <div className="panels mt-4 space-y-4">
          <section>
            <CardHeader title="Progress" />
            <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3">
              {sets.map((set) => <Cover key={set.name} set={set} upload={upload} />)}
              <li>
                <TakeFor upload={upload} target={{ kind: "new", series: "" }} className="flex aspect-[4/5] flex-col items-center justify-center gap-1 rounded-card border border-dashed border-border-strong px-3 text-center">
                  <Plus className="size-6 text-accent" aria-hidden />
                  <span className="text-[0.9375rem] font-semibold">New set</span>
                  <span className="text-[0.8125rem] text-text-muted">A face, a room, a plant</span>
                </TakeFor>
              </li>
            </ul>
          </section>
          <section>
            <CardHeader title="Candid" action={<TakeFor upload={upload} target={{ kind: "candid", series: "" }} className="-mr-2 flex min-h-11 items-center gap-2 rounded-card px-2 text-sm font-semibold text-accent"><Camera className="size-4" aria-hidden /><span aria-hidden>Add</span><span className="sr-only">Take a candid photo</span></TakeFor>} />
            {candid.length ? <PhotoGrid photos={candid} /> : <p className="text-sm text-text-secondary">Anything else worth keeping. As many a day as you like.</p>}
          </section>
        </div>
      ) : <EmptyState icon={Camera} family="life" message="Photograph what you want to see change, such as your face, a room or a plant. Each is its own set, and plays back as a timelapse." />}
    </>
  );
}

/** The two buttons, and what went wrong with the last photo or camera. */
function AnyPhoto({ upload }: { upload: Upload }) {
  const problem = upload.msg ?? upload.camera.msg;
  return (
    <>
      <PhotoPicker busy={false} onPhoto={upload.onAnyPhoto} />
      {problem ? <p role="alert" className="text-sm text-critical">{problem}</p> : null}
    </>
  );
}

/** One tap to the camera for a place already chosen. The tap sets it too, for the computer's camera, which answers later. */
function TakeFor({ upload, target, className, children }: { upload: Upload; target: Target; className: string; children: React.ReactNode }) {
  return (
    <label className={`press cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ${className}`} onClick={() => upload.setTo(target)}>
      {children}
      <PhotoInput camera={upload.camera} onPhoto={(f) => { upload.setTo(target); upload.onPhoto(f); }} />
    </label>
  );
}

function Cover({ set: { name, photos, run, hasToday }, upload }: { set: Upload["sets"][number]; upload: Upload }) {
  const latest: DailyPhoto & { src?: string } = photos[0];
  return (
    <li className="flex min-w-0 flex-col">
      <Link href={`/photos?series=${encodeURIComponent(name)}`} className="press block">
        {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, already resized on upload */}
        <img src={latest.src ?? `/api/files/${latest.fileId}`} alt="" className={`aspect-[4/5] ${PICTURE}`} />
        <span className="mt-2 block truncate text-[0.9375rem] font-semibold">{name}</span>
        <span className="block text-[0.8125rem] text-text-muted">{many(photos.length)}</span>
        {run.current > 1 ? <span className="block text-[0.8125rem] font-semibold text-spark">{run.current} days in a row</span> : null}
      </Link>
      <div className="mt-auto pt-2">
        {hasToday
          ? <p className="flex min-h-11 items-center gap-2 text-sm text-good"><Check className="size-4" aria-hidden />Today&apos;s is in</p>
          : <TakeFor upload={upload} target={{ kind: "set", series: name }} className="flex min-h-11 items-center justify-center gap-2 rounded-card bg-surface-2 text-sm font-semibold"><Camera className="size-4" aria-hidden /><span>Add today&apos;s<span className="sr-only"> photo to {name}</span></span></TakeFor>}
      </div>
    </li>
  );
}

/** One set: its run, its first photo beside its latest, its timelapse, and every photo in it. */
export function OneSet({ upload, name }: { upload: Upload; name: string }) {
  const set = upload.opened, photos: Shown[] = upload.opened?.photos ?? [];
  const now = photos[0], then = photos.at(-1);
  return (
    <>
      <Card className="cut-card mt-3 space-y-3 p-5">
        {set && set.run.current > 1 ? <p className="font-display text-2xl leading-tight font-bold text-spark"><span data-numeric className="text-4xl"><CountUp>{set.run.current}</CountUp></span> days in a row</p> : null}
        <p className="text-[0.9375rem] text-text-secondary">{set?.hasToday ? "Today's photo is in. A new one replaces it." : "No photo yet today."}{set && set.run.best > Math.max(1, set.run.current) ? <span className="block text-[0.8125rem] text-text-muted">Your longest run is {set.run.best} days.</span> : null}</p>
        <AnyPhoto upload={upload} />
      </Card>
      {set ? (
        <div className="panels mt-4 space-y-4">
          {now !== then ? (
            <section>
              <CardHeader title="Then and now" />
              <p className="mb-3 text-[0.9375rem] text-text-secondary">{diffDays(now.date, then!.date) === 1 ? "A day" : `${diffDays(now.date, then!.date)} days`} apart.</p>
              <div className="grid grid-cols-2 gap-2">
                {([["Then", then!], ["Now", now]] as const).map(([label, p]) => (
                  <figure key={label} className="min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.src ?? `/api/files/${p.fileId}`} alt={`${label}, ${when(p.date)}`} className={`aspect-[4/5] ${PICTURE}`} />
                    <figcaption className="mt-1 text-[0.8125rem] text-text-muted"><span className="font-semibold text-text">{label}</span> {when(p.date)}</figcaption>
                  </figure>
                ))}
              </div>
              <details className="mt-2">
                <summary className="flex min-h-11 cursor-pointer items-center text-[0.9375rem] font-medium">Play all {photos.length} as a timelapse</summary>
                <div className="pt-2"><Timelapse frames={[...photos].reverse()} /></div>
              </details>
            </section>
          ) : null}
          <section>
            <CardHeader title={many(photos.length)} />
            <PhotoGrid photos={photos} />
          </section>
        </div>
      ) : <EmptyState icon={Camera} family="life" message={`No photos in ${name} yet. The first one you add starts it.`} />}
    </>
  );
}

/** Photos newest first, a month at a time. Tap one to see it full size. */
function PhotoGrid({ photos }: { photos: Shown[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const months = [...new Set(photos.map((p) => p.date.slice(0, 7)))];
  return (
    <div className="space-y-6">
      {months.map((month) => (
        <div key={month} role="group" aria-labelledby={`month-${month}`}>
          <h3 id={`month-${month}`} className="mb-2 text-[0.9375rem] font-semibold">{monthLabel(`${month}-01`)}</h3>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
            {photos.map((p, i) => (p.date.startsWith(month) ? <PhotoTile key={p.id} {...p} onOpen={() => setOpen(i)} /> : null))}
          </div>
        </div>
      ))}
      {open !== null ? <PhotoViewer photos={photos} at={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PhotoTile({ id, fileId, date, caption, src, waiting, onOpen }: Shown & { onOpen: () => void }) {
  return (
    <figure className="min-w-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <button type="button" onClick={onOpen} aria-label={`Open photo from ${date}`} className="press block w-full"><img src={src ?? `/api/files/${fileId}`} alt={caption || `Photo from ${date}`} loading={src ? "eager" : "lazy"} className={`aspect-square ${PICTURE}`} /></button>
      <figcaption className="flex min-h-11 items-center justify-between gap-1 text-[0.8125rem]">
        <span data-numeric className="font-medium">{shortDate(date)}</span>
        {waiting ? null : <ActButton icon="delete" url={`/api/photos/${id}`} method="DELETE" ask={`Delete the photo from ${when(date)}?`} preview={caption} aria-label={`Delete photo from ${date}`}>Delete</ActButton>}
      </figcaption>
    </figure>
  );
}

/** Oldest to newest at a steady pace. It starts when you press Play, and the slider steps through by hand. */
function Timelapse({ frames }: { frames: { fileId: string; date: string; src?: string }[] }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setI((n) => (n + 1 >= frames.length ? (setPlaying(false), n) : n + 1)), 250);
    return () => clearInterval(t);
  }, [playing, frames.length]);
  const f = frames[Math.min(i, frames.length - 1)];
  return (
    <div className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={f.src ?? `/api/files/${f.fileId}`} alt={`Photo from ${f.date}`} className={`mx-auto aspect-square max-w-sm ${PICTURE}`} />
      <div className="flex items-center gap-3">
        <Button type="button" onClick={() => { if (i + 1 >= frames.length) setI(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play"}</Button>
        <input type="range" min={0} max={frames.length - 1} value={i} onChange={(e) => { setPlaying(false); setI(+e.target.value); }} className="h-11 min-w-0 flex-1" aria-label="Scrub timelapse" />
        <span className="text-xs text-text-muted tabular-nums">{when(f.date)}</span>
      </div>
    </div>
  );
}
