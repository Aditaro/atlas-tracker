"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { quietRequest, SAVED_EVENT } from "@/lib/api-client";
import { sortOut, type Moment, type Seen } from "@/lib/moments";

const PLAY = "atlas:moment", KEYS = "atlas:moments:", SWITCH = "atlas:moments-switch", OFF = `${KEYS}off`;
/** Long enough for the tick itself to be seen first, and on opening Atlas, for the page to be drawn. */
const AFTER_SAVE = 900, AFTER_OPEN = 2500;

function recall(key: string): Seen | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") as Seen | null; } catch { return null; }
}

/** Looks for something new after every save, and holds what is waiting to play. */
export function useMoments(userId: string) {
  const [queue, setQueue] = useState<Moment[]>([]);
  useEffect(() => {
    const key = KEYS + userId;
    let timer: ReturnType<typeof setTimeout>, here = true;
    const look = async () => {
      if (localStorage.getItem(OFF)) return;
      const { ok, body } = await quietRequest("/api/moments", "GET");
      if (!here || !ok || !Array.isArray(body?.moments)) return;
      const { fresh, seen } = sortOut(body.moments, recall(key), body.today);
      // If it can't be remembered it isn't played, or it would come back every time.
      try { localStorage.setItem(key, JSON.stringify(seen)); } catch { return; }
      if (fresh.length) setQueue((q) => [...q, ...fresh]);
    };
    const soon = (after: number) => { clearTimeout(timer); timer = setTimeout(() => void look(), after); };
    // A set in a workout under way earns nothing until the workout is finished.
    const saved = (e: Event) => { if (!/\/sets$/.test((e as CustomEvent<string | undefined>).detail ?? "")) soon(AFTER_SAVE); }, switched = () => soon(0), play = (e: Event) => setQueue([(e as CustomEvent<Moment>).detail]);
    soon(AFTER_OPEN);
    window.addEventListener(SAVED_EVENT, saved); window.addEventListener(PLAY, play); window.addEventListener(SWITCH, switched);
    return () => { here = false; clearTimeout(timer); window.removeEventListener(SAVED_EVENT, saved); window.removeEventListener(PLAY, play); window.removeEventListener(SWITCH, switched); };
  }, [userId]);
  return { now: queue[0], more: queue.length > 1, next: () => setQueue((q) => q.slice(1)) };
}

export const playMoment = (moment: Moment) => window.dispatchEvent(new CustomEvent<Moment>(PLAY, { detail: moment }));

const onSwitch = (changed: () => void) => { window.addEventListener(SWITCH, changed); return () => window.removeEventListener(SWITCH, changed); };
/** Whether they play on their own. Kept on this phone. Turned back on, it starts by taking note, so nothing from the meantime plays. */
export function useMomentsOn() {
  const on = useSyncExternalStore(onSwitch, () => !localStorage.getItem(OFF), () => true);
  const set = (to: boolean) => { for (const key of Object.keys(localStorage)) if (key.startsWith(KEYS)) localStorage.removeItem(key); if (!to) localStorage.setItem(OFF, "1"); window.dispatchEvent(new Event(SWITCH)); };
  return { on, set };
}

/** False until the scene reaches its beat, which is when the words come in. */
export function useBeat(ms: number) {
  const [struck, setStruck] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => { setStruck(true); navigator.vibrate?.([14, 70, 24]); }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return struck;
}
