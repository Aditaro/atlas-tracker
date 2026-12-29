"use client";

import { useId, useState } from "react";

/** One reading, already written the way it should be read. */
export type Point = { label: string; value: number; shown: string; note?: string };

/**
 * Reading a chart is a slider laid over it: drag a finger along, use the arrow keys, or have it read out.
 * One control for all three, and the page still scrolls under a thumb.
 */
function Scrub({ points, at, onAt, label, shown }: { points: Point[]; at: number; onAt: (i: number) => void; label: string; shown: string }) {
  return <input type="range" min={0} max={points.length - 1} step={1} value={at} onChange={(e) => onAt(Number(e.target.value))} aria-label={label} aria-valuetext={shown} className="scrub absolute inset-0 size-full" />;
}

const say = (p: Point) => `${p.label}: ${p.shown}${p.note ? `, ${p.note}` : ""}`;
function Readout({ id, point }: { id: string; point: Point }) {
  return <p id={id} className="mb-2 flex flex-wrap items-baseline gap-x-2"><span data-numeric className="font-display text-xl font-bold">{point.shown}</span><span className="text-[0.8125rem] text-text-muted">{point.label}{point.note ? `, ${point.note}` : ""}</span></p>;
}
const Ends = ({ points, last }: { points: Point[]; last?: string }) => <p aria-hidden className="mt-1 flex justify-between text-xs text-text-muted"><span>{points[0].label}</span><span>{last ?? points[points.length - 1].label}</span></p>;

/** Change over time. `compare` is another run of the same thing, dashed; `target` a line to reach. Starts on the newest point. */
export function Trend({ points, label, color = "var(--accent)", compare, target, quiet, className = "h-36" }: { points: Point[]; label: string; color?: string; compare?: number[]; target?: number; /** The latest value is already written above: name a point only once one is touched. */ quiet?: boolean; className?: string }) {
  const [picked, setAt] = useState<number | null>(null);
  const id = useId();
  if (points.length === 0) return null;
  const at = Math.min(picked ?? points.length - 1, points.length - 1);
  const all = [...points.map((p) => p.value), ...(compare ?? []), ...(target === undefined ? [] : [target])];
  const low = Math.min(...all), high = Math.max(...all), pad = (high - low || Math.abs(high) || 1) * 0.12;
  const slots = Math.max(points.length, compare?.length ?? 0) - 1 || 1;
  const x = (i: number) => (points.length === 1 && slots === 1 ? 50 : (i / slots) * 100), y = (v: number) => 100 - ((v - low + pad) / (high - low + 2 * pad)) * 100;
  const path = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join("");
  const line = path(points.map((p) => p.value));
  return (
    <figure className="m-0" style={{ color }}>
      <div className={`text-text ${quiet && picked === null ? "invisible" : ""}`}><Readout id={id} point={points[at]} /></div>
      <div className={`relative ${className}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible" aria-hidden>
          {points.length > 1 ? <path d={`${line}L${x(points.length - 1)} 100L0 100Z`} fill="currentColor" opacity={0.14} /> : null}
          {target === undefined ? null : <path d={`M0 ${y(target)}H100`} stroke="var(--border-strong)" strokeWidth={1.5} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />}
          {compare ? <path d={path(compare)} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeDasharray="3 5" vectorEffect="non-scaling-stroke" /> : null}
          <path d={line} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={`M${x(at)} 0V100`} stroke="var(--border-strong)" vectorEffect="non-scaling-stroke" opacity={picked === null ? 0 : 1} />
        </svg>
        <span aria-hidden className="absolute size-3 -translate-1/2 rounded-full border-2 border-surface bg-current" style={{ left: `${x(at)}%`, top: `${y(points[at].value)}%` }} />
        {points.length > 1 ? <div className="absolute inset-y-0 left-0" style={{ width: `${x(points.length - 1)}%` }}><Scrub points={points} at={at} onAt={setAt} label={label} shown={say(points[at])} /></div> : null}
      </div>
      {points.length > 1 && !compare ? <Ends points={points} /> : null}
    </figure>
  );
}

/** Amounts side by side. Only the one you're reading is at full strength: the biggest, the latest if several tie, until you pick another. */
export function Bars({ points, label, color = "var(--accent)", start = "highest", className = "h-32" }: { points: Point[]; label: string; color?: string; start?: "highest" | "last"; className?: string }) {
  const [picked, setAt] = useState<number | null>(null);
  const id = useId();
  if (points.length === 0) return null;
  const high = Math.max(...points.map((p) => p.value), 0);
  const first = start === "last" ? points.length - 1 : points.map((p) => p.value).lastIndexOf(Math.max(...points.map((p) => p.value)));
  const at = Math.min(picked ?? first, points.length - 1);
  return (
    <figure className="m-0">
      <Readout id={id} point={points[at]} />
      <div className={`relative flex items-end gap-[3px] border-b border-border ${className}`}>
        {points.map((p, i) => <span key={i} aria-hidden className="rise-in flex-1 rounded-t-[3px] transition-[background-color]" style={{ height: high > 0 && p.value > 0 ? `max(3px, ${(p.value / high) * 100}%)` : 0, background: i === at ? color : `color-mix(in srgb, ${color} 38%, var(--surface-3))` }} />)}
        {points.length > 1 ? <Scrub points={points} at={at} onAt={setAt} label={label} shown={say(points[at])} /> : null}
      </div>
      {points.length > 1 ? <Ends points={points} /> : null}
    </figure>
  );
}
