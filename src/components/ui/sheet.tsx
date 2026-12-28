"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

/**
 * A panel over the page. Show it by rendering it, and stop rendering it in `onClose`. It is a native dialog, so the
 * phone's back button, Escape and a tap outside close it, and nothing behind it can be reached meanwhile.
 */
export function Sheet({ label, onClose, className, children }: { label: string; onClose: () => void; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.showModal();
    // Taken off the page while open, it can't hand focus back itself.
    return () => { if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
      className={cn("confirm-in m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto overscroll-contain rounded-card border border-border bg-surface p-0 text-text backdrop:bg-black/60", className)}
    >
      {children}
    </dialog>
  );
}
