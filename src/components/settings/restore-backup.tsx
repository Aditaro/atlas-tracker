"use client";

import { useState } from "react";
import { LOCALE } from "@/lib/dates";

/** Load a backup file. The phone checks every record before swapping it in, then starts Atlas again. */
export function RestoreBackup({ replacing }: { replacing: boolean }) {
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [msg, setMsg] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (replacing && !confirm("Replace everything in Atlas on this phone with this backup? What's here now is backed up first.")) return;
    setState("working"); setMsg(null);
    const res = await fetch("/__device/restore", { method: "POST", body: file }).catch(() => null);
    const body = await res?.json().catch(() => null);
    if (!res?.ok) { setState("idle"); return setMsg(body?.error ?? "That didn't work, and nothing was changed. Try again."); }
    const go = await fetch("/__device/restore/confirm", { method: "POST" }).catch(() => null);
    if (!go?.ok) { setState("idle"); return setMsg("That didn't work, and nothing was changed. Try again."); }
    setState("done"); setMsg(`${body.rows.toLocaleString(LOCALE)} records checked. Starting Atlas again…`);
    setTimeout(() => { location.href = "atlas://restart"; }, 1200);
  }
  return (
    <div>
      <label className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface-2 px-4 text-sm font-medium focus-within:outline-2 focus-within:outline-accent ${state === "idle" ? "" : "opacity-60"}`}>
        {state === "working" ? "Checking the backup…" : "Restore from a backup"}
        <input type="file" disabled={state !== "idle"} onChange={onFile} className="sr-only" />
      </label>
      {msg ? <p role={state === "done" ? "status" : "alert"} className={`mt-2 text-sm ${state === "done" ? "text-good" : "text-critical"}`}>{msg}</p> : null}
    </div>
  );
}
