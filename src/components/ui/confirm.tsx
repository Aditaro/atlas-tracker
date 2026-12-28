"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Question = { ask: string; yes: string; preview?: string | null; answer: (yes: boolean) => void };
let show: ((q: Question) => void) | null = null;

/** Ask before something that can't be taken back, naming the thing. `preview` is the start of what's in it. Resolves true only when they tap `yes`. */
export function confirmFirst(ask: string, yes = "Delete", preview?: string | null): Promise<boolean> {
  return new Promise((answer) => (show ? show({ ask, yes, preview, answer }) : answer(false)));
}

/** The one box every question appears in. Lives in the root layout, above any open sheet. */
export function ConfirmHost() {
  const ref = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  useEffect(() => { show = setQuestion; return () => { show = null; }; }, []);
  useEffect(() => { if (question) ref.current?.showModal(); }, [question]);
  // Never ask about something that is no longer on screen.
  const pathname = usePathname();
  useEffect(() => () => ref.current?.close(), [pathname]);
  if (!question) return null;
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="confirm-ask"
      aria-describedby={question.preview?.trim() ? "confirm-preview" : undefined}
      // Escape, the back gesture and a tap outside all count as no.
      onClose={(e) => { question.answer(e.currentTarget.returnValue === "yes"); setQuestion(null); }}
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
      className="confirm-in m-auto w-[calc(100%-2rem)] max-w-sm rounded-card bg-surface p-0 text-text backdrop:bg-black/60"
    >
      {/* The buttons close the box themselves; the first one, Cancel, is what Enter does. */}
      <form method="dialog" className="p-5">
        <p id="confirm-ask" className="text-base text-pretty break-words">{question.ask}</p>
          {question.preview?.trim() ? <p id="confirm-preview" className="mt-3 line-clamp-3 border-l-2 border-border-strong pl-3 text-sm break-words whitespace-pre-line text-text-secondary">{question.preview.trim()}</p> : null}
        <div className="mt-5 flex gap-2">
          <Button type="submit" value="no" className="h-12 flex-1">Cancel</Button>
          <Button type="submit" value="yes" variant="danger" className="h-12 flex-1">{question.yes}</Button>
        </div>
      </form>
    </dialog>
  );
}
