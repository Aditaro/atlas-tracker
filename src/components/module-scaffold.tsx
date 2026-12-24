import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { FAMILIES, MODULES, type FamilyKey, type LensDef, type ModuleKey } from "@/config/modules";

/**
 * Header + preview body for module routes that exist but have no feature yet.
 *
 * Each one shows a worked EXAMPLE of the rows that screen will hold, clearly
 * marked as such. A blank panel tells you nothing; a sample row tells you what
 * the screen is for and lets the layout be judged before it's wired up.
 */

export function ModuleHeader({
  module,
  title,
  back,
}: {
  module: ModuleKey | LensDef;
  title?: string;
  back?: { href: string; label: string };
}) {
  const def = typeof module === "string" ? MODULES[module] : module;
  const family = "family" in def ? def.family : null;
  const Icon = def.icon;

  return (
    <header className="pt-2 pb-1">
      {back ? (
        <Link
          href={back.href}
          className="-mt-1 inline-flex min-h-11 items-center gap-1 pr-3 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex items-center gap-2">
        <Icon
          className={`size-5 shrink-0 ${family ? "" : "text-accent"}`}
          style={family ? { color: `var(--f-${family})` } : undefined}
          aria-hidden
        />
        <h1 className="font-display text-3xl font-bold">{title ?? def.label}</h1>
      </div>
    </header>
  );
}

export type ExampleRow = {
  /** Left-hand label — the thing itself. */
  title: string;
  /** Secondary line underneath. */
  detail?: string;
  /** Right-hand value. Set in the mono face, since these are read in columns. */
  value?: string;
};

export function Pending({
  what,
  family,
  rows,
}: {
  what: string;
  /** Family whose hue tints the example rows. Lens screens omit it. */
  family?: FamilyKey;
  rows?: ExampleRow[];
}) {
  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-text-secondary">{what}</p>

      {rows && rows.length > 0 ? (
        <div className="rounded-card border border-border bg-surface">
          <p className="border-b border-border px-4 py-2 text-[11px] font-medium text-text-muted">
            Example — not your data
          </p>
          <ul>
            {rows.map((row) => (
              <li
                key={row.title}
                className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0"
              >
                {family ? (
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: `var(--f-${FAMILIES[family].token})` }}
                  />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{row.title}</span>
                  {row.detail ? (
                    <span className="block truncate text-xs text-text-muted">
                      {row.detail}
                    </span>
                  ) : null}
                </span>
                {row.value ? (
                  <span
                    data-numeric
                    className="shrink-0 text-sm text-text-secondary"
                  >
                    {row.value}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
