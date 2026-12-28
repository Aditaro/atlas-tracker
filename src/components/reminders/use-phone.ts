"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SAVED_EVENT } from "@/lib/api-client";

/* The Android app tells the page through window.__atlasNotify; a browser has its own Notification. */
type Allowed = "granted" | "default" | "denied" | "unsupported";
/** Undefined in a browser. */
export const phoneNotify = () => (window as { __atlasNotify?: Allowed }).__atlasNotify;
const watch = (tell: () => void) => { addEventListener("atlas-notify", tell); return () => removeEventListener("atlas-notify", tell); };
const permission = (): Allowed => phoneNotify() ?? (typeof Notification === "undefined" ? "unsupported" : Notification.permission);
const go = (what: "sync" | "test" | "settings") => { location.href = `atlas://reminders/${what}`; };

export function useNotifications() {
  const allowed = useSyncExternalStore(watch, permission, () => "granted" as const);
  const onPhone = useSyncExternalStore(watch, () => Boolean(phoneNotify()), () => false);
  const ask = () => { if (phoneNotify()) location.href = "atlas://notifications"; else void Notification.requestPermission().then(() => dispatchEvent(new Event("atlas-notify"))); };
  return { allowed, onPhone, ask };
}

/** In the Android app, have the phone fetch its reminders again once saving pauses, so closing Atlas right after loses nothing. */
export function usePhonePlan() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const saved = () => { clearTimeout(timer); timer = setTimeout(() => { if (phoneNotify()) go("sync"); }, 300); };
    addEventListener(SAVED_EVENT, saved);
    return () => { clearTimeout(timer); removeEventListener(SAVED_EVENT, saved); };
  }, []);
}

/** A test that takes the same road as a real reminder: the phone's own alarm, with Atlas open or closed. */
export function useTestReminder() {
  const [sent, setSent] = useState<"no" | "coming" | "late">("no");
  useEffect(() => {
    if (sent !== "coming") return;
    const timer = setTimeout(() => setSent("late"), 15_000);
    return () => clearTimeout(timer);
  }, [sent]);
  return { sent, send: () => { go("test"); setSent("coming"); }, openSettings: () => go("settings") };
}
