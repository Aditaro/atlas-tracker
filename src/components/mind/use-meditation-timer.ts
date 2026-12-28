"use client";

import { useEffect, useRef, useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

function bell() {
  try {
    const ctx = new AudioContext();
    for (const [i, hz] of [660, 880].entries()) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.6;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      o.start(t); o.stop(t + 1.6);
    }
  } catch { /* no audio available: the on-screen message still shows */ }
}

/** Countdown with a bell. The end time is a wall-clock instant, so a throttled background tab still finishes on time. */
export function useMeditationTimer(today: string) {
  const { act, error, pending } = useAct();
  const [minutes, setMinutes] = useState(10);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [kind, setKind] = useState("");
  const [note, setNote] = useState("");
  const ran = useRef(0);

  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const remaining = Math.max(0, endsAt - Date.now());
      setLeft(remaining);
      if (remaining === 0) { setEndsAt(null); setDone(ran.current); bell(); }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [endsAt]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    void act("/api/meditation", "POST", { id: newId(), date: today, minutes: done, kind: kind || null, note: note || null }, () => { setDone(null); setKind(""); setNote(""); });
  }

  return {
    minutes, setMinutes: (value: string) => setMinutes(Math.max(1, Math.min(240, Number(value) || 1))),
    running: endsAt !== null, left, done, kind, setKind, note, setNote, error, pending, save,
    begin: () => { ran.current = minutes; setEndsAt(Date.now() + minutes * 60000); },
    stop: () => setEndsAt(null),
    discard: () => setDone(null),
  };
}
