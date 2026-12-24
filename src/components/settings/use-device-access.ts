"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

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

/** What this browser says about itself: its address, whether Atlas is installed, and its storage. */
export function useDeviceAccess() {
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

  return { device, storage, copied, copyOrigin };
}
