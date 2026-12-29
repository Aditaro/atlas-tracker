"use client";

import { useEffect, useRef, useState } from "react";
import { withJustSaved, type Saved } from "@/lib/just-saved";
import { photoPlace } from "@/lib/photo-sets";

/** The server's photos, with the ones saved on this page there at once and drawn from memory, so nothing waits for a refresh. */
export function useJustSaved<T extends { id: string; date?: string; series?: string | null; candid?: boolean }>(photos: T[]) {
  const [saved, setSaved] = useState<Saved<T>[]>([]);
  const urls = useRef<string[]>([]);
  useEffect(() => { const made = urls.current; return () => made.splice(0).forEach((u) => URL.revokeObjectURL(u)); }, []);

  const here = (s: Saved<T>) => !s.arrived && photos.some((p) => p.id === s.row.id);
  // Remembered, so deleting it later doesn't make it look unsent again.
  if (saved.some(here)) setSaved(saved.map((s) => (here(s) ? { ...s, arrived: true } : s)));

  function add(row: T, picture: Blob) {
    const src = URL.createObjectURL(picture);
    urls.current.push(src);
    setSaved((all) => [...all.filter((s) => photoPlace(s.row) !== photoPlace(row)), { row, src, arrived: false }]);
  }
  return { list: withJustSaved(photos, saved), add };
}
