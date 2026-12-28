"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/use-toast";

/** The one line that says it saved, or didn't. Lives in the root layout, so it stays while the page under it changes. */
export function ToastHost() {
  const ref = useRef<HTMLDivElement>(null);
  const { now, clear } = useToast();
  useEffect(() => {
    if (!now) return;
    const el = ref.current;
    // A popover, opened again each time, sits above an open sheet or box. Without support it is an ordinary fixed line.
    el?.hidePopover?.();
    el?.showPopover?.();
    const gone = setTimeout(clear, now.bad ? 5000 : 2200);
    return () => clearTimeout(gone);
  }, [now, clear]);
  return (
    <div ref={ref} popover="manual" role="status" className="pointer-events-none fixed inset-x-0 top-auto bottom-[calc(6.5rem+env(safe-area-inset-bottom))] mx-auto w-fit max-w-[calc(100%-2rem)] bg-transparent p-0 lg:bottom-8">
      {now ? (
        <p key={`${now.text}${now.bad}`} className={`confirm-in flex items-center gap-2.5 rounded-3xl border bg-surface-3 px-4 py-2.5 text-sm font-medium text-text shadow-lg ${now.bad ? "border-critical" : "border-border-strong"}`}>
          <svg viewBox="0 0 24 24" aria-hidden className={`size-3.5 shrink-0 ${now.bad ? "fill-critical" : "check-in fill-good"}`}><path d={now.bad ? "M4 0 12 8 20 0 24 4 16 12 24 20 20 24 12 16 4 24 0 20 8 12 0 4Z" : "M0 12.5 3.4 10 9.1 15.8 24 0 10.1 24Z"} /></svg>
          {now.text}
        </p>
      ) : null}
    </div>
  );
}
