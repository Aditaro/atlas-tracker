"use client";

import { chip } from "@/components/ui/chip";

/** What you've used before, as chips under a box: tap one instead of typing it. The browser's own list can't be styled, and the phone app draws it see-through. */
export function Suggest({ label, items, value, onPick }: { label: string; items: string[]; value: string; onPick: (item: string) => void }) {
  const typed = value.trim().toLowerCase();
  const exact = items.some((i) => i.toLowerCase() === typed);
  const shown = items.filter((i) => exact || i.toLowerCase().includes(typed)).slice(0, 8);
  if (!shown.length) return null;
  return (
    <div role="group" aria-label={label} className="mt-2 flex flex-wrap gap-2">
      {shown.map((i) => <button key={i} type="button" aria-pressed={i.toLowerCase() === typed} onClick={() => onPick(i)} className={chip(i.toLowerCase() === typed)}>{i}</button>)}
    </div>
  );
}
