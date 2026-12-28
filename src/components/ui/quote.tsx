import { cn } from "@/lib/cn";
import { lineFor, type Mood } from "@/lib/lines";

/** A few words from someone who has been through worse. */
export function Quote({ mood, seed, className }: { mood: Mood; seed: string | number; className?: string }) {
  const line = lineFor(mood, seed);
  return (
    <figure className={cn("line-in text-sm", className)}>
      <blockquote className="text-pretty text-text-secondary">{line.from ? `“${line.text}”` : line.text}</blockquote>
      {line.from ? <figcaption className="mt-0.5 text-xs text-text-muted">{line.from}</figcaption> : null}
    </figure>
  );
}
