"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

/** Phone only: starts Atlas again as if newly installed. A backup is kept unless you say otherwise. */
export function ResetCard() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [wipe, setWipe] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    if (typed.trim().toUpperCase() !== "RESET") return;
    setState("working"); setError(null);
    const res = await fetch(wipe ? "/__device/reset/wipe" : "/__device/reset", { method: "POST" }).catch(() => null);
    if (!res?.ok) { setState("idle"); return setError("That didn't work, and nothing was cleared. Try again."); }
    setState("done");
    setTimeout(() => { location.href = "atlas://reset"; }, 800);
  }
  return (
    <Card className="mt-4 space-y-3">
      <CardHeader title="Reset Atlas" icon={RotateCcw} />
      <p className="text-sm text-text-secondary">Clears everything on this phone and starts again from the welcome screen: money, journals, photos, habits, reminders and settings.</p>
      {!open ? <Button type="button" onClick={() => setOpen(true)}>Reset everything…</Button> : (
        <form onSubmit={reset} className="space-y-4">
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-accent" />
            <span>Delete the backups on this phone too<span className="block text-xs text-text-muted">{wipe ? "Nothing will be left here to go back to. Files you saved elsewhere aren't touched." : "Otherwise a last backup stays on this phone."}</span></span>
          </label>
          <label className="block text-sm text-text-secondary">Type RESET to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" className={INPUT_CLASS} /></label>
          <FormError error={error} />
          {state === "done" ? <p role="status" className="text-sm text-good">Cleared. Starting Atlas again…</p> : (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="danger" disabled={state !== "idle" || typed.trim().toUpperCase() !== "RESET"}>{state === "working" ? "Clearing…" : "Clear everything"}</Button>
              <Button type="button" variant="ghost" disabled={state !== "idle"} onClick={() => { setOpen(false); setTyped(""); setWipe(false); }}>Cancel</Button>
            </div>
          )}
        </form>
      )}
    </Card>
  );
}
