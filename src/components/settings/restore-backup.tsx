"use client";

import { confirmFirst } from "@/components/ui/confirm";
import { useRestoreBackup } from "@/components/settings/use-restore-backup";

/** Load a backup file. The phone checks every record before swapping it in, then starts Atlas again. */
export function RestoreBackup({ replacing }: { replacing: boolean }) {
  const { state, msg, restore } = useRestoreBackup();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (replacing && !(await confirmFirst("Replace everything in Atlas on this phone with this backup? What's here now is backed up first.", "Replace"))) return;
    void restore(file);
  }
  return (
    <div>
      <label className={`flex min-h-12 cursor-pointer items-center justify-center rounded-card bg-surface-2 px-4 text-base font-semibold hover:bg-surface-3 focus-within:outline-2 focus-within:outline-accent ${state === "idle" ? "" : "opacity-60"}`}>
        {state === "working" ? "Checking the backup…" : "Restore from a backup"}
        <input type="file" disabled={state !== "idle"} onChange={onFile} className="sr-only" />
      </label>
      {msg ? <p role={state === "done" ? "status" : "alert"} className={`mt-2 text-sm ${state === "done" ? "text-good" : "text-critical"}`}>{msg}</p> : null}
    </div>
  );
}
