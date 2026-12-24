"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { useReset } from "@/components/settings/use-reset";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

/** Phone only: starts Atlas again as if newly installed. A backup is kept unless you say otherwise. */
export function ResetCard() {
  const [open, setOpen] = useState(false);
  const { typed, setTyped, wipe, setWipe, state, error, confirmed, reset, clear } = useReset();

  return (
    <Card className="mt-4 space-y-3">
      <CardHeader title="Reset Atlas" icon={RotateCcw} />
      <p className="text-sm text-text-secondary">Clears everything on this phone and starts again from the welcome screen: money, journals, photos, habits, reminders and settings.</p>
      {!open ? <Button type="button" onClick={() => setOpen(true)}>Reset everything…</Button> : (
        <form onSubmit={reset} className="space-y-4">
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
            <span>Delete the backups on this phone too<span className="block text-xs text-text-muted">{wipe ? "Nothing will be left here to go back to. Files you saved elsewhere aren't touched." : "Otherwise this phone's backups stay, with a last one made now."}</span></span>
          </label>
          <label className="block text-sm text-text-secondary">Type RESET to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" className={INPUT_CLASS} /></label>
          <FormError error={error} />
          {state === "done" ? <p role="status" className="text-sm text-good">Cleared. Starting Atlas again…</p> : (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="danger" disabled={state !== "idle" || !confirmed}>{state === "working" ? "Clearing…" : "Clear everything"}</Button>
              <Button type="button" variant="ghost" disabled={state !== "idle"} onClick={() => { setOpen(false); clear(); }}>Cancel</Button>
            </div>
          )}
        </form>
      )}
    </Card>
  );
}
