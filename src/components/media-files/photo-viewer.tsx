"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { shortDate } from "@/lib/dates";

/** Photos go back years, so the year is always there. */
export const when = (date: string) => `${shortDate(date)} ${date.slice(0, 4)}`;

export type ViewPhoto = { fileId: string; date?: string; series?: string | null; caption?: string | null; /** One just saved, still in memory. */ src?: string };

const ROUND = "absolute z-10 grid size-11 place-items-center rounded-full bg-black/60 text-white";

/** Photos full size, one to a screen. The browser does the swiping; arrow keys and the side buttons move too. */
export function PhotoViewer({ photos, at, onClose }: { photos: ViewPhoto[]; at: number; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const first = useRef(at);
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
    strip.current!.scrollTo({ left: first.current * strip.current!.clientWidth, behavior: "instant" });
  }, []);
  const go = (by: 1 | -1) => strip.current!.scrollBy({ left: by * strip.current!.clientWidth });

  return (
    <dialog
      ref={box}
      aria-label="Photos"
      onClose={onClose}
      onKeyDown={(e) => { const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (by) { e.preventDefault(); go(by); } }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-black p-0 text-white"
    >
      <button type="button" aria-label="Close" onClick={() => box.current?.close()} className={`${ROUND} top-[max(0.75rem,env(safe-area-inset-top))] right-3`}><X className="size-5" aria-hidden /></button>
      <ul ref={strip} className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto">
        {photos.map((p) => (
          <li key={p.fileId} className="flex w-full shrink-0 snap-center snap-always flex-col">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated, already resized on upload */}
            <img src={p.src ?? `/api/files/${p.fileId}`} alt={p.caption || (p.date ? `Photo from ${when(p.date)}` : "Photo")} loading="lazy" className="min-h-0 w-full flex-1 object-contain" />
            {p.date || p.caption ? (
              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
                {p.caption ? <p className="text-base text-pretty break-words">{p.caption}</p> : null}
                {p.date ? <p className="mt-1 text-sm text-white/70">{when(p.date)}{p.series ? ` · ${p.series}` : ""}</p> : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {/* A finger swipes; a mouse needs something to press. */}
      {photos.length > 1 ? (
        <div className="pointer-coarse:hidden">
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className={`${ROUND} top-1/2 left-3`}><ChevronLeft className="size-5" aria-hidden /></button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className={`${ROUND} top-1/2 right-3`}><ChevronRight className="size-5" aria-hidden /></button>
        </div>
      ) : null}
    </dialog>
  );
}
