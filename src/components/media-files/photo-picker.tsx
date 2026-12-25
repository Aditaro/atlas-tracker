"use client";

import { Camera, ImagePlus } from "lucide-react";
import { needsLiveCamera, useCamera } from "@/components/media-files/use-camera";
import { Button } from "@/components/ui/button";

const PICK = "flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

/** Take a photo or choose one: the same two buttons wherever Atlas asks for a photo. */
export function PhotoPicker({ busy, onPhoto }: { busy: boolean; onPhoto: (photo: File) => void }) {
  const camera = useCamera(onPhoto);
  const input = (take: boolean) => (
    <input type="file" accept="image/*" {...(take ? { capture: "environment" as const } : {})} disabled={busy} className="sr-only"
      onClick={(e) => { if (take && needsLiveCamera()) { e.preventDefault(); void camera.open(); } }}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPhoto(f); }} />
  );

  if (camera.on) {
    return (
      <div className="space-y-3">
        <video ref={camera.video} autoPlay playsInline muted aria-label="Camera" className="mx-auto max-h-[55vh] w-full -scale-x-100 rounded-lg bg-black object-contain" />
        <div className="flex gap-2">
          <Button type="button" variant="primary" size="lg" className="flex-1" onClick={camera.snap}>Take it</Button>
          <Button type="button" size="lg" onClick={camera.close}>Cancel</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className={`${PICK} bg-accent text-accent-ink`}><Camera className="size-4" aria-hidden />{busy ? "Opening…" : "Take photo"}{input(true)}</label>
        <label className={`${PICK} border border-border bg-surface-2`}><ImagePlus className="size-4" aria-hidden />Choose photo{input(false)}</label>
      </div>
      {camera.msg ? <p role="alert" className="text-sm text-critical">{camera.msg}</p> : null}
    </div>
  );
}
