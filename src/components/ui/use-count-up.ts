"use client";

import { useLayoutEffect, useRef } from "react";
import { countFrame } from "@/lib/count-frame";

/** Counts the text of an element up to `text`, or on from what it said before. Drawn straight onto the page, so nothing around it renders again. */
export function useCountUp(text: string, lasts: number) {
  const ref = useRef<HTMLSpanElement>(null), before = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!, node = el.firstChild as Text | null, from = before.current;
    before.current = text;
    if (node) node.data = text; // a count cut short never leaves a wrong number
    if (!node || from === text || countFrame(text, from, 0) === text || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.style.minWidth = `${el.getBoundingClientRect().width}px`; // what stands beside it stays put
    let frame = 0, start = 0;
    const draw = (now: number) => {
      start ||= now;
      const part = Math.min((now - start) / lasts, 1);
      node.data = countFrame(text, from, 1 - (1 - part) ** 3);
      if (part < 1) frame = requestAnimationFrame(draw); else el.style.minWidth = "";
    };
    node.data = countFrame(text, from, 0);
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); el.style.minWidth = ""; };
  }, [text, lasts]);
  return ref;
}
