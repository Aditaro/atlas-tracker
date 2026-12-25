"use client";

import { useEffect, useRef, useState } from "react";

/** The computer's camera, live on the page. Phones open their own camera app instead. */
export function useCamera(onPhoto: (photo: File) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const here = useRef(true);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  // Closing it, or leaving the page, must switch the camera off.
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [stream]);

  async function open() {
    setMsg(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1600 }, height: { ideal: 1200 } } });
      if (here.current) setStream(s); else s.getTracks().forEach((t) => t.stop());
    } catch (e) {
      setMsg((e as Error).name === "NotAllowedError" ? "Allow the camera for this site and try again, or choose a photo." : "Couldn't open a camera. Choose a photo instead.");
    }
  }
  function snap() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    canvas.toBlob((b) => { if (b) { setStream(null); onPhoto(new File([b], "photo.png", { type: b.type })); } });
  }
  return { video, on: !!stream, msg, open, snap, close: () => setStream(null) };
}

/** Browsers ignore `capture` on a computer and show the file picker, so there we open the camera ourselves. */
export const needsLiveCamera = () => !matchMedia("(pointer: coarse)").matches && !!navigator.mediaDevices?.getUserMedia;
