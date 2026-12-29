"use client";

import { useEffect, useRef, useState } from "react";
import type { Moves } from "@/components/story/moves";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Shows one frame of a sprite inside `box`. Quietly does nothing where the scene leaves that sprite out. */
function show(box: Element | null, sprite: string, frame: number) {
  const el = box?.querySelector(`[data-sprite="${sprite}"]`);
  if (el) el.setAttribute("viewBox", `${frame * Number(el.getAttribute("width"))} 0 ${el.getAttribute("width")} ${el.getAttribute("height")}`);
}
async function play(box: Element | null, sprite: string, frames: number[], ms: number) {
  for (const f of frames) { show(box, sprite, f); await wait(ms); }
}
async function strike(box: Element | null, foe: number[], ms: number) {
  await play(box, "hero", [0, 3, 3], 90);
  show(box, "hero", 4);
  void play(box, "spark", [0, 1, 2, 3], 80);
  await play(box, "foe", foe, ms);
  show(box, "hero", 5); await wait(110); show(box, "hero", 0);
}

/**
 * Moves the scene inside `box`: breathing while you look, a blow each time `strikes` goes up, now and then one in return. With no `moves`, only you breathe.
 * Still while off screen, and for anyone who asked for less motion.
 */
export function useFight({ moves, strikes = 0 }: { moves: Moves | null; strikes?: number }) {
  const box = useRef<HTMLSpanElement>(null), busy = useRef(false), [falling, setFalling] = useState(false);
  const key = moves ? JSON.stringify(moves) : "";

  useEffect(() => {
    const el = box.current, foe = key ? (JSON.parse(key) as Moves) : null;
    if (!el) return;
    let beat = 0, timer: ReturnType<typeof setInterval> | undefined;
    const tick = async () => {
      if (busy.current || document.hidden || calm()) return;
      beat++;
      show(el, "hero", [0, 1, 2, 1][beat % 4]);
      if (!foe) return;
      if (beat % 40) return show(el, "foe", foe.idle[beat % foe.idle.length]);
      busy.current = true;
      setTimeout(() => show(el, "hero", 6), 220);
      await play(el, "foe", foe.attack, 170);
      show(el, "foe", foe.idle[0]); show(el, "hero", 0);
      busy.current = false;
    };
    const eye = new IntersectionObserver(([e]) => { clearInterval(timer); if (e.isIntersecting) timer = setInterval(() => void tick(), 260); });
    eye.observe(el);
    return () => { eye.disconnect(); clearInterval(timer); };
  }, [key]);

  useEffect(() => {
    if (!strikes || !key || busy.current || calm()) return;
    const foe = JSON.parse(key) as Moves;
    busy.current = true;
    void strike(box.current, foe.hit, 90).then(() => { show(box.current, "foe", foe.idle[0]); busy.current = false; });
  }, [strikes, key]);

  /** The last blow: the foe goes down and stays there until `getUp`. */
  async function finish() {
    if (!moves || falling) return;
    setFalling(true);
    while (busy.current) await wait(50); // let its own move end first
    busy.current = true;
    if (calm()) show(box.current, "foe", moves.fall.at(-1)!);
    else { await strike(box.current, moves.fall, 170); await wait(500); }
  }
  const getUp = () => { busy.current = false; setFalling(false); };
  return { box, finish, falling, getUp };
}
