"use client";

import { Camera as CameraIcon, ImagePlus } from "lucide-react";
import { needsLiveCamera, useCamera } from "@/components/media-files/use-camera";
import { Button } from "@/components/ui/button";

const PICK = "flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-card px-2 text-center text-sm font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

type Camera = ReturnType<typeof useCamera>;

/** Goes inside a label, which is the button. With a camera it takes a photo, without one it chooses. */
export function PhotoInput({ camera, disabled, onPhoto }: { camera?: Camera; disabled?: boolean; onPhoto: (photo: File) => void }) {
  return (
    <input type="file" accept="image/*" {...(camera ? { capture: "environment" as const } : {})} disabled={disabled} className="sr-only"
      onClick={(e) => { if (camera && needsLiveCamera()) { e.preventDefault(); void camera.open(); } }}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPhoto(f); }} />
  );
}

export function LiveCamera({ camera: { video, snap, close } }: { camera: Camera }) {
  return (
    <div className="space-y-3">
      <video ref={video} autoPlay playsInline muted aria-label="Camera" className="mx-auto max-h-[55vh] w-full -scale-x-100 rounded-card bg-black object-contain" />
      <div className="flex gap-2">
        <Button type="button" variant="primary" size="lg" className="flex-1" onClick={snap}>Take it</Button>
        <Button type="button" size="lg" onClick={close}>Cancel</Button>
      </div>
    </div>
  );
}

/** Take a photo or choose one: the same two buttons wherever Atlas asks for a photo. */
export function PhotoPicker({ busy, onPhoto }: { busy: boolean; onPhoto: (photo: File) => void }) {
  const camera = useCamera(onPhoto);
  if (camera.on) return <LiveCamera camera={camera} />;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className={`${PICK} bg-accent text-accent-ink`}><CameraIcon className="size-4" aria-hidden />{busy ? "Saving…" : "Take photo"}<PhotoInput camera={camera} disabled={busy} onPhoto={onPhoto} /></label>
        <label className={`${PICK} bg-surface-2`}><ImagePlus className="size-4" aria-hidden />Choose photo<PhotoInput disabled={busy} onPhoto={onPhoto} /></label>
      </div>
      {camera.msg ? <p role="alert" className="text-sm text-critical">{camera.msg}</p> : null}
    </div>
  );
}
