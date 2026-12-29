import { cn } from "@/lib/cn";
import { tint } from "@/components/ui/rows";

export function Card({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-card bg-surface p-4",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  action,
  accent,
  icon: Icon,
}: {
  title: string;
  action?: React.ReactNode;
  /** A module token name, e.g. "habits". Pairs with the icon, never alone. */
  accent?: string;
  icon?: React.ComponentType<{
    className?: string;
    style?: React.CSSProperties;
  }>;
}) {
  return (
    <header className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold [overflow-wrap:anywhere] text-text">
        {Icon ? (
          <Icon
            className="size-4 shrink-0"
            style={accent ? { color: `var(--f-${accent})` } : undefined}
          />
        ) : null}
        {title}
      </h2>
      {action}
    </header>
  );
}

/**
 * Empty states are an invitation to act, never a blank panel — every one of
 * these names the single next thing to do.
 */
export function EmptyState({
  message,
  action,
  icon: Icon,
  family,
}: {
  message: string;
  action?: React.ReactNode;
  /** The section's own icon, drawn large. */
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  family?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      {Icon ? <span aria-hidden className="cut-card grid size-20 place-items-center" style={tint(family)}><Icon className="size-10" strokeWidth={1.25} /></span> : null}
      <p className="max-w-[34ch] text-sm text-pretty text-text-secondary">{message}</p>
      {action}
    </div>
  );
}
