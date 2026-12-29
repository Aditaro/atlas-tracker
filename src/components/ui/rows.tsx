import Link from "next/link";
import { cn } from "@/lib/cn";

/** A section's colour, thinned behind its own full colour. Six families, or the accent. */
export const tint = (family?: string) => {
  const color = family ? `var(--f-${family})` : "var(--accent)";
  return { color, background: `color-mix(in srgb, ${color} 18%, transparent)` };
};

/** What a row is, at a glance: an icon on its section's colour. Always beside words. */
export function Tile({ icon: Icon, family }: { icon: React.ComponentType<{ className?: string }>; family?: string }) {
  return <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-card" style={tint(family)}><Icon className="size-5" /></span>;
}

/** The day itself as the marker, for things written on a date. */
export function DayMark({ day, weekday }: { day: number | string; weekday: string }) {
  return <span className="w-10 shrink-0 text-center"><span data-numeric className="block font-display text-2xl leading-none font-bold">{day}</span><span className="text-xs text-text-muted">{weekday}</span></span>;
}

export function Rows({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("divide-y divide-border", className)} {...props} />;
}

/** One line of a list: what it is, its name and one detail, and its number at the end. */
export function Row({ href, lead, title, detail, end, children }: {
  href?: string;
  lead?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  end?: React.ReactNode;
  /** Buttons, beside the link and never inside it. */
  children?: React.ReactNode;
}) {
  const inside = <>
    {lead}
    <span className="min-w-0 flex-1"><span className="block truncate text-[0.9375rem] font-medium">{title}</span>{detail ? <span className="block truncate text-[0.8125rem] text-text-muted">{detail}</span> : null}</span>
    {end ? <span data-numeric className="shrink-0 text-right text-[0.9375rem] font-semibold">{end}</span> : null}
  </>;
  const line = "flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2";
  return <li className="flex items-center gap-1">{href ? <Link href={href} className={`press ${line}`}>{inside}</Link> : <div className={line}>{inside}</div>}{children}</li>;
}

export type DayState = "done" | "part" | "missed" | "off";
const DAY: Record<DayState, string> = { done: "bg-habits", part: "bg-habits/45", missed: "bg-surface-3", off: "bg-surface-3 opacity-40" };
/** The last few days as marks, oldest first. `label` says it in words. */
export function DayDots({ days, label }: { days: readonly DayState[]; label: string }) {
  return <span role="img" aria-label={label} className="flex shrink-0 gap-[3px]">{days.map((d, i) => <span key={i} className={`h-4 w-[7px] rounded-[2px] ${DAY[d]}`} />)}</span>;
}

/** Progress in cuts, not a pill: `filled` of `of`, slanted like a blade. At most 12 cuts, so a big number still fits. */
export function Meter({ filled, of, label, className = "bg-accent" }: { filled: number; of: number; label: string; className?: string }) {
  const cuts = Math.min(12, Math.max(1, Math.round(of))), on = of > 0 ? Math.min(1, Math.max(0, filled / of)) * cuts : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={Math.min(of, Math.max(0, filled))} className="flex gap-1 px-1">
      {Array.from({ length: cuts }, (_, i) => <span key={i} className="h-2.5 flex-1 -skew-x-[20deg] overflow-hidden bg-surface-3"><span className={`grow-in block h-full ${className}`} style={{ width: `${Math.min(1, Math.max(0, on - i)) * 100}%`, animationDelay: `${i * 30}ms` }} /></span>)}
    </div>
  );
}
