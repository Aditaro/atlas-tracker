"use client";

import { useEffect, useRef } from "react";

const STAR = "M12 0 C13.6 8 16 10.4 24 12 C16 13.6 13.6 16 12 24 C10.4 16 8 13.6 0 12 C8 10.4 10.4 8 12 0 Z";

/** The app's one flourish: the star from its icon, for finishing something. `big` is for a new level. Never blocks a tap. */
export function StarBurst({ play, big = false }: { play: number; big?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!play || !ref.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    navigator.vibrate?.([12, 60, 18]);
    const stars = [...ref.current.children] as HTMLElement[];
    const running = stars.map((el, i) => {
      const angle = (i / stars.length) * Math.PI * 2 - Math.PI / 2, far = (i % 2 ? 46 : 72) * (big ? 2 : 1);
      return el.animate([
        { transform: "translate(0,0) scale(0)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * far * 0.8}px,${Math.sin(angle) * far * 0.8}px) scale(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${Math.cos(angle) * far}px,${Math.sin(angle) * far}px) scale(0)`, opacity: 0 },
      ], { duration: big ? 1100 : 720, delay: i * 14, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    });
    return () => running.forEach((a) => a.cancel());
  }, [play, big]);
  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {Array.from({ length: big ? 18 : 8 }, (_, i) => <svg key={i} viewBox="0 0 24 24" className="col-start-1 row-start-1 opacity-0" width={(i % 2 ? 9 : 15) * (big ? 1.4 : 1)} fill={i % 2 ? "var(--accent)" : "var(--spark)"}><path d={STAR} /></svg>)}
    </span>
  );
}
