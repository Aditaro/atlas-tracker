"use client";

import { useEffect, useRef } from "react";
import { LiveCamera } from "@/components/media-files/photo-picker";
import { OneSet, PhotoHome } from "@/components/media-files/photo-sets";
import { useUploadPhoto, type Target, type Upload } from "@/components/media-files/use-upload-photo";
import { Button } from "@/components/ui/button";
import { chip } from "@/components/ui/chip";
import { INPUT_CLASS as INPUT } from "@/components/ui/form";
import { shortDate } from "@/lib/dates";
import { EVERYDAY, sameSet, type DailyPhoto } from "@/lib/photo-sets";

/** Your sets and candid photos, or the one set in `open`. While you add a photo, only that shows. */
export function DailyPhotos({ today, photos, open }: { today: string; photos: DailyPhoto[]; open?: string }) {
  const upload = useUploadPhoto({ today, photos, open });
  if (upload.camera.on) return <div className="mt-3"><LiveCamera camera={upload.camera} /></div>;
  if (upload.shot) return <AddPhoto today={today} upload={upload} />;
  return open === undefined ? <PhotoHome upload={upload} /> : <OneSet upload={upload} name={open} />;
}

/** Look at it, say where it goes, then save. Nothing is stored until you say so. */
function AddPhoto({ today, upload }: { today: string; upload: Upload }) {
  const { shot, to, setTo, sets, date, setDate, caption, setCaption, msg, busy, replaces, save, retake } = upload;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current!.focus(), []); // it took the place of the page you were on
  const pick = (label: string, target: Target, on: boolean) => <button key={label} type="button" aria-pressed={on} onClick={() => setTo(target)} className={chip(on)}>{label}</button>;

  return (
    <div ref={box} tabIndex={-1} aria-label="Add a photo" role="group" className="mt-3 scroll-mt-20 space-y-5 outline-none">
      {/* eslint-disable-next-line @next/next/no-img-element -- not uploaded yet */}
      <img src={shot!.url} alt="The photo you just took" className="mx-auto max-h-[38vh] rounded-card outline-1 -outline-offset-1 outline-text/15" />
      <p role="status" className="-mt-3 min-h-4 text-center text-xs text-text-muted">{shot!.ready ? "" : "Getting it ready…"}</p>
      <fieldset>
        <legend className="mb-2 text-base font-semibold">Where does it go?</legend>
        <p className="mb-1 text-[0.8125rem] text-text-muted">A set, one photo a day</p>
        <div className="flex flex-wrap gap-2">
          {sets.map(({ name }) => pick(name, { kind: "set", series: name }, to?.kind === "set" && sameSet(to.series, name)))}
          {pick("New set", { kind: "new", series: "" }, to?.kind === "new")}
        </div>
        {to?.kind === "new" ? <label className="mt-3 block text-sm text-text-secondary">Name of the set<input className={INPUT} value={to.series} onChange={(e) => setTo({ kind: "new", series: e.target.value })} maxLength={60} placeholder={`Face, room, a plant. Empty is ${EVERYDAY}`} /></label> : null}
        <p className="mt-4 mb-1 text-[0.8125rem] text-text-muted">Anything else, as many as you like</p>
        {pick("Candid", { kind: "candid", series: "" }, to?.kind === "candid")}
      </fieldset>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className="min-w-0 text-sm text-text-secondary">Caption<input className={INPUT} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} placeholder="Optional" /></label>
        <label className="text-sm text-text-secondary">Day<input type="date" max={today} className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      {replaces ? <p className="text-sm text-text-secondary">Saving replaces the photo in {replaces.name} for {date === today ? "today" : shortDate(date)}.</p> : null}
      {msg ? <p role="alert" className="text-sm text-critical">{msg}</p> : null}
      <div className="flex gap-2">
        <Button type="button" variant="primary" size="lg" className="flex-1" disabled={busy || !to} onClick={save}>{busy ? "Saving…" : "Save photo"}</Button>
        <Button type="button" size="lg" disabled={busy} onClick={retake}>Retake</Button>
      </div>
    </div>
  );
}
