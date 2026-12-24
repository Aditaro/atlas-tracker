"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";
import { uploadForm } from "@/lib/api-client";

/** Shrink on the device: a 12 MP phone photo becomes ~300 KB, which keeps the database and backups small. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
}

const PICK = "grid min-h-14 cursor-pointer place-items-center rounded-lg px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

/** Take or choose, look at it, then save. Nothing is stored until you say so. */
export function UploadPhoto({ today, series, hasToday, last }: { today: string; series: string[]; hasToday: boolean; last: string | null }) {
  const router = useRouter();
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [date, setDate] = useState(today);
  const [seriesName, setSeries] = useState(last ?? "");
  const [caption, setCaption] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);
  // The phone app must not shut itself down while a photo exists only on this page.
  useEffect(() => {
    document.documentElement.dataset.unsaved = shot ? "1" : "";
    return () => { document.documentElement.dataset.unsaved = ""; };
  }, [shot]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true); setMsg(null);
    try { const blob = await shrink(f); setShot({ blob, url: URL.createObjectURL(blob) }); } catch { setMsg("Couldn't read that image. Try another one."); }
    setBusy(false);
  }
  async function save() {
    if (!shot) return;
    setBusy(true); setMsg(null);
    const body = new FormData();
    body.set("file", shot.blob, "photo.jpg"); body.set("date", date); body.set("series", seriesName); body.set("caption", caption);
    const res = await uploadForm("/api/photos", body); // one photo per day, so a repeat replaces rather than duplicates
    setBusy(false);
    if (!res.ok) return setMsg(res.error ?? "That didn't save. Your photo is still here, so try again.");
    setShot(null); setCaption(""); router.refresh();
  }
  const input = (camera: boolean) => <input type="file" accept="image/*" {...(camera ? { capture: "environment" as const } : {})} disabled={busy} onChange={onFile} className="sr-only" />;

  if (!shot) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-text-secondary">{hasToday ? "Today's photo is in. A new one replaces it." : "No photo yet today."}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className={`${PICK} bg-accent text-accent-ink`}>{busy ? "Opening…" : "Take photo"}{input(true)}</label>
          <label className={`${PICK} border border-border bg-surface-2`}>Choose photo{input(false)}</label>
        </div>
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
        <Button type="button" size="lg" disabled={busy} onClick={() => setShot(null)}>Retake</Button>
      </div>
    </div>
  );
}

export function PhotoTile({ id, fileId, date, caption, series }: { id: string; fileId: string; date: string; caption: string | null; series: string | null }) {
  const router = useRouter();
  const [error, setError] = useState(false);
  return (
    <figure className="overflow-hidden rounded-card border border-border bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, already resized on upload */}
      <img src={`/api/files/${fileId}`} alt={caption ?? `Photo from ${date}`} loading="lazy" className="aspect-square w-full object-cover" />
      <figcaption className="flex items-center justify-between gap-1 p-2 text-xs text-text-muted">
        <span>{date}{series ? ` · ${series}` : ""}</span>
        <button type="button" className="relative after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:text-critical" aria-label={`Delete photo from ${date}`} onClick={async () => {
          if (!confirm("Delete this photo?")) return;
          const res = await fetch(`/api/photos/${id}`, { method: "DELETE" }).catch(() => null);
          if (res?.ok) router.refresh(); else setError(true);
        }}>Delete</button>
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
