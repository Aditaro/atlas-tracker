"use client";

import { useEffect, useState } from "react";
import { shrink } from "@/components/media-files/shrink";

/** `url` is the photo as it came, to look at straight away; `small` is what gets sent, a moment later. */
type Shot = { url: string; small: Promise<Blob>; ready: boolean };

/** One photo taken or chosen, and not sent anywhere yet. */
export function usePhoto() {
  const [shot, setShot] = useState<Shot | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const url = shot?.url;

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  // The phone app must not shut itself down while a photo exists only on this page.
  useEffect(() => {
    document.documentElement.dataset.unsaved = url ? "1" : "";
    return () => { document.documentElement.dataset.unsaved = ""; };
  }, [url]);

  function onPhoto(f: File) {
    const mine = URL.createObjectURL(f), small = shrink(f);
    setMsg(null);
    setShot({ url: mine, small, ready: false });
    // Only if it is still the one on screen: they may have pressed Retake meanwhile.
    small.then(
      () => setShot((s) => (s?.url === mine ? { ...s, ready: true } : s)),
      () => { setShot((s) => (s?.url === mine ? null : s)); setMsg("Couldn't read that image. Try another one."); },
    );
  }

  /** What to send, once it is ready. Null if it can't be read, which `msg` then says. */
  const small = () => shot?.small.catch(() => null) ?? null;

  return { shot, small, clear: () => setShot(null), msg, setMsg, onPhoto };
}
