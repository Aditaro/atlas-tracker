/**
 * One row inside a Stats card — title, an optional detail line, a value.
 *
 * Deliberately the same shape as `ExampleRow` in `module-scaffold.tsx`'s
 * `<Pending>`, so shipping this page reads as "the same rows, now real"
 * rather than a redesign.
 */
export function StatRow({
  title,
  detail,
  value,
}: {
  title: string;
  detail?: string;
  value: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-border py-3 last:border-0">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{title}</span>
        {detail ? (
          <span className="block truncate text-xs text-text-muted">{detail}</span>
        ) : null}
      </span>
      <span data-numeric className="shrink-0 text-sm text-text-secondary">
        {value}
      </span>
    </li>
  );
}
