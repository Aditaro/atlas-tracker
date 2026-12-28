"use client";

import { useState, useSyncExternalStore } from "react";
import { useClientValue } from "@/components/ui/use-client-value";

/** What the Android app says in describe() in Updates.kt. */
export type Update = {
  auto: "on" | "off" | "blocked";
  version: string;
  phase: "idle" | "looking" | "downloading" | "waiting" | "installing" | "asking";
  note: string;
  percent: number;
  /** Android lets Atlas install. */
  allowed: boolean;
  /** The newer version, and its size in bytes. */
  found?: string;
  size?: number;
};

/** The one button and the words around it. */
export function updateView({ version, phase, note, percent, allowed, found, size }: Update) {
  const idle = found
    ? { label: `Update to ${found}`, tap: "install" as const, busy: false, about: `You have ${version}. The download is ${Math.round((size ?? 0) / 1e6)} MB.` }
    : { label: "Check for an update", tap: "check" as const, busy: false, about: `You have Atlas ${version}.` };
  switch (phase) {
    case "looking": return { ...idle, label: "Looking…", busy: true, news: "" };
    case "downloading": return { ...idle, label: `Downloading ${percent}%`, busy: true, news: "Keep Atlas open. It closes by itself to finish." };
    case "installing": return { ...idle, label: "Installing…", busy: true, news: "Atlas closes to finish. Open it again in a moment." };
    case "waiting": return { ...idle, label: "Update now", tap: "install" as const, news: "Ready. Atlas is waiting for you to save what you were writing or recording. Update now closes it without waiting." };
    case "asking": return { ...idle, tap: "install" as const, news: "Android is asking if Atlas may update. Say yes there. If you closed that box, tap the button." };
  }
  const allow = found && !allowed ? "Android first asks if Atlas may install apps. Allow it there and come back, and the update goes on by itself." : "";
  return { ...idle, news: note || allow };
}

const watch = (tell: () => void) => { addEventListener("atlas-updates", tell); return () => removeEventListener("atlas-updates", tell); };
const now = () => (window as { __atlasUpdate?: Update }).__atlasUpdate;
const go = (what: "on" | "off" | "check" | "install") => { location.href = `atlas://updates/${what}`; };

/** Updating is the Android app's job. It tells the page how things stand, and the page passes on what you tap. */
export function useUpdates() {
  const update = useSyncExternalStore(watch, now, () => undefined);
  return update ? { ...update, ...updateView(update), go } : null;
}

const KEY = "atlas.update.hidden";
const hidden = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

/** For Home: only with automatic updates on and a newer version known, until you hide that version. */
export function useReadyUpdate() {
  const update = useUpdates();
  const before = useClientValue(hidden, null);
  const [closed, setClosed] = useState<string | null>(null);
  if (update?.auto !== "on" || !update.found || (update.phase === "idle" && [before, closed].includes(update.found))) return null;
  const found = update.found;
  return { ...update, found, hide: () => { try { localStorage.setItem(KEY, found); } catch { /* it will simply show again */ } setClosed(found); } };
}
