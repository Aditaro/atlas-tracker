"use client";

import { Play } from "lucide-react";
import { playMoment, useMomentsOn } from "@/components/moments/use-moments";
import { Rows } from "@/components/ui/rows";
import { isNumber, type Moment } from "@/lib/moments";

/** The ones you hold now, to watch again. */
export function MomentList({ moments }: { moments: Moment[] }) {
  return (
    <Rows>
      {moments.map((m) => (
        <li key={m.key}>
          <button type="button" onClick={() => playMoment(m)} className="press flex min-h-14 w-full items-center gap-3 py-2 text-left">
            <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-medium">{isNumber(m) ? `${m.big} ${m.title}` : m.title}</span><span className="block text-[0.8125rem] text-text-muted">{isNumber(m) ? m.line : m.big}</span></span>
            <Play aria-hidden className="size-4 shrink-0 text-accent" />
          </button>
        </li>
      ))}
    </Rows>
  );
}

export function MomentSwitch() {
  const { on, set } = useMomentsOn();
  return (
    <label className="flex min-h-14 items-center justify-between gap-3 text-[0.9375rem]">
      Play them as they happen
      <input type="checkbox" role="switch" checked={on} onChange={() => set(!on)} />
    </label>
  );
}
