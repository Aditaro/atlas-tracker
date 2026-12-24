import { cn } from "@/lib/cn";

export function Card({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-card border border-border bg-surface p-4 shadow-[var(--shadow)]",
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
      <h2 className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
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
}: {
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-sm text-text-muted">{message}</p>
      {action}
    </div>
  );
}
