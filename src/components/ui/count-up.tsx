"use client";

import { useCountUp } from "@/components/ui/use-count-up";

/** A big number that counts up when it appears, and on to its new value when it changes. For the one number that leads a screen, not for lists. */
export function CountUp({ children, lasts = 700 }: { children: string | number; lasts?: number }) {
  const text = String(children);
  return <span ref={useCountUp(text, lasts)} className="inline-block">{text}</span>;
}
