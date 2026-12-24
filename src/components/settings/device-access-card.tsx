"use client";

import { Check, Copy, MonitorSmartphone } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { formatBytes } from "@/lib/format-bytes";

type DeviceState = {
  origin: string;
  isInstalled: boolean;
  isLocalOnly: boolean;
  isSecure: boolean;
};

let cachedDevice: DeviceState | null = null;

function readDeviceState(): DeviceState | null {
  if (typeof window === "undefined") return null;
  const host = window.location.hostname;
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const next = {
    origin: window.location.origin,
    isInstalled: standalone,
    isLocalOnly: host === "localhost" || host === "127.0.0.1" || host === "::1",
    isSecure: window.isSecureContext,
  } satisfies DeviceState;
  if (cachedDevice
    && cachedDevice.origin === next.origin
    && cachedDevice.isInstalled === next.isInstalled
    && cachedDevice.isLocalOnly === next.isLocalOnly
    && cachedDevice.isSecure === next.isSecure) return cachedDevice;
  cachedDevice = next;
  return cachedDevice;
}

function subscribeDeviceState(callback: () => void) {
  const media = window.matchMedia("(display-mode: standalone)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/**
 * Per-device guidance belongs in the browser, not the database: installation,
 * clipboard access and secure-context status differ between a laptop and phone
 * even though both read and write the same Atlas deployment.
 */
export function DeviceAccessCard() {
  const device = useSyncExternalStore(subscribeDeviceState, readDeviceState, () => null);
  const [copied, setCopied] = useState(false);
  const [storage, setStorage] = useState<StorageEstimate | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!navigator.storage?.estimate) {
      queueMicrotask(() => {
        if (active) setStorage(null);
      });
      return () => {
        active = false;
      };
    }
    void navigator.storage.estimate().then(
      (estimate) => {
        if (active) setStorage(estimate);
      },
      () => {
        if (active) setStorage(null);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function copyOrigin() {
    if (!device || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(device.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  }

  return <Card className="mt-4 space-y-3">
    <CardHeader title="This device" icon={MonitorSmartphone} />
    {!device ? <p className="text-sm text-text-muted">Checking this device…</p> : <>
      <p className="text-sm text-text-secondary">
        {device.isInstalled ? "Atlas is installed as an app on this device." : "Use your browser’s install control to add Atlas as an app on this device."}
      </p>
      <output className="block break-all rounded-lg bg-surface-2 p-3 font-mono text-xs text-text-secondary">{device.origin}</output>
      {device.isLocalOnly ? <p className="text-sm text-text-secondary">This is a laptop-only address. To use Atlas on a phone, open the private HTTPS Tailscale address for this same deployment, then sign in with the same account.</p> : <><p className="text-sm text-text-secondary">A phone or laptop using this exact private address shares the same Postgres data. Refresh the other device after a write to see it.</p><Button type="button" size="sm" variant="surface" onClick={copyOrigin} disabled={!navigator.clipboard?.writeText}>{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy device link</>}</Button></>}
      {!device.isSecure ? <p className="text-xs text-warning">This origin is not secure. Use Tailscale HTTPS for phone installation and browser notifications.</p> : null}
      <p className="text-xs text-text-muted">Today habit check-ins can queue after a network loss. Other changes need a connection; Settings has the pending-sync status.</p>
      {storage === undefined ? <p className="text-xs text-text-muted">Checking browser storage…</p> : storage ? <p className="text-xs text-text-muted">Browser storage: {formatBytes(storage.usage) ?? "unknown"} used{formatBytes(storage.quota) ? ` of ${formatBytes(storage.quota)} available to Atlas` : ""}.</p> : <p className="text-xs text-text-muted">This browser does not report an Atlas storage estimate.</p>}
    </>}
  </Card>;
}
