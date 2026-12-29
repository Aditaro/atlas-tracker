"use client";

import { useSyncExternalStore } from "react";

/** What the Android app says in describe() in Copies.kt. */
export type Copy = { on: false } | { on: true; /** In Google Drive, not somewhere else. */ drive: boolean; /** The last one that worked, in milliseconds. 0 before the first. */ at: number; failed: boolean; busy: boolean };

const watch = (tell: () => void) => { addEventListener("atlas-copies", tell); return () => removeEventListener("atlas-copies", tell); };
const now = () => (window as { __atlasCopies?: Copy }).__atlasCopies;

/** The daily copy of the backup is the Android app's job. It says how things stand, and the page passes on what you tap. */
export function useCopies() {
  const copy = useSyncExternalStore(watch, now, () => undefined);
  return copy ? { copy, go: (what: "choose" | "now" | "stop") => { location.href = `atlas://copies/${what}`; } } : null;
}

/** A copy that quietly stopped is worse than none: you think you have one. */
export const copyLate = (copy: Copy, now: number) => copy.on && copy.failed && now - copy.at > 7 * 86_400_000;
