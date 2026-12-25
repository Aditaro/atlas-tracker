"use client";

import { useSyncExternalStore } from "react";

type Phone = { __atlasUpdates?: "on" | "off" | "blocked"; __atlasVersion?: string; __atlasUpdateNews?: string };
const phone = () => window as Phone;
const watch = (tell: () => void) => { addEventListener("atlas-updates", tell); return () => removeEventListener("atlas-updates", tell); };
const go = (what: "on" | "off" | "check") => () => { location.href = `atlas://updates/${what}`; };

/** Updating is the Android app's job. It tells the page how things stand, and the page passes on what you tap. */
export function useUpdates() {
  const state = useSyncExternalStore(watch, () => phone().__atlasUpdates, () => undefined);
  const version = useSyncExternalStore(watch, () => phone().__atlasVersion, () => undefined);
  const news = useSyncExternalStore(watch, () => phone().__atlasUpdateNews, () => undefined);
  return { state, version, news, turnOn: go("on"), turnOff: go("off"), check: go("check") };
}
