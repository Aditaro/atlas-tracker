"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";

type Cue = "none" | "chime" | "pulse";
type StoredAlertPreferences = { cue: Cue; notifications: boolean };

const KEY = "atlas.study-timer-alerts.v1";
const CHANGE_EVENT = "atlas:study-timer-alerts";
const DEFAULTS: StoredAlertPreferences = { cue: "none", notifications: false };
let cachedRaw: string | null | undefined;
let cachedPreferences = DEFAULTS;

function readPreferences(): StoredAlertPreferences {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cachedPreferences;
    if (!raw) {
      cachedRaw = raw;
      cachedPreferences = DEFAULTS;
      return cachedPreferences;
    }
    const parsed = JSON.parse(raw) as Partial<StoredAlertPreferences>;
    cachedRaw = raw;
    cachedPreferences = {
      cue: parsed.cue === "chime" || parsed.cue === "pulse" ? parsed.cue : "none",
      notifications: parsed.notifications === true,
    };
    return cachedPreferences;
  } catch {
    cachedRaw = undefined;
    cachedPreferences = DEFAULTS;
    return cachedPreferences;
  }
}

function notificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

function readPermission(): NotificationPermission | "unsupported" {
  return notificationSupported() ? Notification.permission : "unsupported";
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

/** Per-device alerts. Audio is explicitly unlocked by a tap for mobile browsers. */
export function useTimerAlerts() {
  const preferences = useSyncExternalStore(subscribe, readPreferences, () => DEFAULTS);
  const permission = useSyncExternalStore(subscribe, readPermission, () => "unsupported" as const);
  const audio = useRef<AudioContext | null>(null);

  const save = useCallback((next: StoredAlertPreferences) => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Keep a session-only preference if private mode blocks storage.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const unlockAudio = useCallback(async () => {
    if (typeof window === "undefined" || !("AudioContext" in window)) return false;
    audio.current ??= new window.AudioContext();
    try {
      await audio.current.resume();
      return true;
    } catch {
      return false;
    }
  }, []);

  const setCue = useCallback(async (cue: Cue) => {
    if (cue !== "none") await unlockAudio();
    save({ ...preferences, cue });
  }, [preferences, save, unlockAudio]);

  const requestNotifications = useCallback(async () => {
    if (!notificationSupported()) return false;
    await unlockAudio();
    const next = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    save({ ...preferences, notifications: next === "granted" });
    return next === "granted";
  }, [preferences, save, unlockAudio]);

  const testCue = useCallback(async () => {
    if (preferences.cue === "none") return false;
    if (!(await unlockAudio())) return false;
    playCue(audio.current, preferences.cue);
    return true;
  }, [preferences.cue, unlockAudio]);

  const notify = useCallback(async ({ title, body }: { title: string; body: string }) => {
    if (preferences.cue !== "none") playCue(audio.current, preferences.cue);
    if (!preferences.notifications || !notificationSupported() || Notification.permission !== "granted") return;
    try {
      const registration = "serviceWorker" in navigator
        ? await navigator.serviceWorker.getRegistration()
        : undefined;
      if (registration) {
        await registration.showNotification(title, {
          body,
          tag: "atlas-study-timer",
        });
      } else {
        new Notification(title, { body, tag: "atlas-study-timer" });
      }
    } catch {
      // Browser alerts are best effort. The visual timer remains authoritative.
    }
  }, [preferences]);

  return {
    cue: preferences.cue,
    permission,
    setCue,
    testCue,
    requestNotifications,
    notify,
  };
}

function playCue(context: AudioContext | null, cue: Exclude<Cue, "none">) {
  if (!context || context.state !== "running") return;
  const start = context.currentTime;
  const notes = cue === "chime" ? [523.25, 659.25] : [440, 440, 660];
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const at = start + index * (cue === "chime" ? 0.16 : 0.1);
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.24);
  });
}
