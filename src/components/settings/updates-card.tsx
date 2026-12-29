"use client";

import { X } from "lucide-react";
import { useReadyUpdate, useUpdates } from "@/components/settings/use-updates";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";

export function UpdatesCard() {
  const update = useUpdates();
  if (!update) return null;
  const { auto, found, phase, percent, label, tap, busy, about, news, go } = update;
  return (
    <section aria-label="Updates" className="space-y-3">
      <CardHeader title="Updates" />
      <div className="space-y-3">
        <p className="text-[0.9375rem] text-text-secondary">{about}</p>
        <Button type="button" variant={found ? "primary" : "surface"} size="lg" className="w-full" disabled={busy} onClick={() => go(tap)}><span data-numeric>{label}</span></Button>
        {phase === "downloading" ? <Progress percent={percent} /> : null}
        <p role="status" className="text-sm text-text-secondary empty:hidden">{news}</p>
      </div>
      <div className="space-y-2 border-t border-border pt-3">
        <label className="flex items-center gap-3">
          <span className="flex-1 text-[0.9375rem] font-medium">Update by itself</span>
          <input type="checkbox" role="switch" checked={auto !== "off"} onChange={() => go(auto === "off" ? "on" : "off")} />
        </label>
        <p className="text-sm text-text-secondary">
          {auto === "on"
            ? "Atlas keeps itself up to date. It looks about once a day, while your phone is idle and on Wi-Fi."
            : "Atlas can update itself while your phone is idle and on Wi-Fi. It gets new versions from its page on GitHub, sends nothing you wrote, and your entries stay."}
        </p>
        {auto === "off" ? <p className="text-sm text-text-secondary">Android will ask you to allow Atlas to install apps. It only ever installs itself.</p> : null}
        {auto === "blocked" ? (
          <>
            <p role="alert" className="text-sm text-critical">Android isn&apos;t letting Atlas install yet. Tap Allow, then let Atlas install apps on the page that opens.</p>
            <Button type="button" onClick={() => go("on")}>Allow</Button>
          </>
        ) : null}
      </div>
    </section>
  );
}

/** On Home, only when there is something to install. */
export function UpdateReady() {
  const update = useReadyUpdate();
  if (!update) return null;
  const { found, phase, percent, label, tap, busy, about, news, go, hide } = update;
  return (
    <section aria-label="Update" className="rise-in space-y-2 rounded-card border border-border bg-surface py-2 pr-1 pl-4">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">Atlas {found} is ready</h2>
          <p role="status" className="text-xs text-text-muted">{news || about}</p>
        </div>
        <Button type="button" className="shrink-0" disabled={busy} onClick={() => go(tap)}><span data-numeric>{phase === "idle" ? "Update" : label}</span></Button>
        {phase === "idle" ? <button type="button" aria-label={`Hide the update to ${found}`} onClick={hide} className="grid size-11 shrink-0 place-items-center text-text-muted hover:text-text"><X className="size-4" /></button> : null}
      </div>
      {phase === "downloading" ? <div className="pr-3 pb-1"><Progress percent={percent} /></div> : null}
    </section>
  );
}

function Progress({ percent }: { percent: number }) {
  return (
    <div role="progressbar" aria-label="Download" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-surface-3">
      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  );
}
