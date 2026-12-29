import { cn } from "@/lib/cn";

/** A hairline inside the edge, so a pale picture doesn't melt into the page. */
export const PICTURE = "object-cover outline-1 -outline-offset-1 outline-text/15";

/** A title's cover. Without a picture, its name set on the section's colour, in the same shape. `children` lie over the bottom. */
export function Cover({ src, title, className, children }: { src: string | null; title: string; className?: string; children?: React.ReactNode }) {
  return (
    <span className={cn("relative block aspect-[2/3] overflow-hidden rounded-card bg-life/20", className)}>
      {src
        // eslint-disable-next-line @next/next/no-img-element -- private, stored on this device
        ? <img src={src} alt="" loading="lazy" className={`size-full rounded-card ${PICTURE}`} />
        : <span className="line-clamp-6 p-2.5 font-display text-[0.9375rem] leading-tight font-semibold hyphens-auto break-words text-text">{title}</span>}
      {children}
    </span>
  );
}
