"use client";

import { Check, Copy } from "lucide-react";
import { useDeviceAccess } from "@/components/settings/use-device-access";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { formatBytes } from "@/lib/format-bytes";

/**
 * Per-device guidance belongs in the browser, not the database: installation,
 * clipboard access and secure-context status differ between a laptop and phone
 * even though both read and write the same Atlas deployment.
 */
export function DeviceAccessCard() {
  const { device, storage, copied, copyOrigin } = useDeviceAccess();

  return <section aria-label="This device" className="space-y-3">
    <CardHeader title="This device" />
    {!device ? <p className="text-sm text-text-muted">Checking this device…</p> : <>
      <p className="text-sm text-text-secondary">
        {device.isInstalled ? "Atlas is installed as an app on this device." : "Use your browser’s install control to add Atlas as an app on this device."}
      </p>
      <output className="block break-all rounded-card bg-surface-2 p-3 font-mono text-[0.8125rem] text-text-secondary">{device.origin}</output>
      {device.isLocalOnly ? <p className="text-sm text-text-secondary">This is a laptop-only address. To use Atlas on a phone, open the private HTTPS Tailscale address for this same deployment, then sign in with the same account.</p> : <><p className="text-sm text-text-secondary">A phone or laptop using this exact private address shares the same Postgres data. Refresh the other device after a write to see it.</p><Button type="button" size="sm" variant="surface" onClick={copyOrigin} disabled={!navigator.clipboard?.writeText}>{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy device link</>}</Button></>}
      {!device.isSecure ? <p className="text-[0.8125rem] text-warn">This origin is not secure. Use Tailscale HTTPS for phone installation and browser notifications.</p> : null}
      <p className="text-[0.8125rem] text-text-muted">Today habit check-ins can queue after a network loss. Other changes need a connection; Settings has the pending-sync status.</p>
      {storage === undefined ? <p className="text-[0.8125rem] text-text-muted">Checking browser storage…</p> : storage ? <p className="text-[0.8125rem] text-text-muted">Browser storage: {formatBytes(storage.usage) ?? "unknown"} used{formatBytes(storage.quota) ? ` of ${formatBytes(storage.quota)} available to Atlas` : ""}.</p> : <p className="text-[0.8125rem] text-text-muted">This browser does not report an Atlas storage estimate.</p>}
    </>}
  </section>;
}
