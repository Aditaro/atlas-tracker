import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MenuButton } from "@/components/shell/menu-drawer";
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
  actions,
}: {
  /** Gives the icon, and the name where there is no `title`. A page with a way back shows no icon. */
  module?: ModuleKey | LensDef;
  title?: string;
  back?: { href: string; label: string };
  /** Buttons for the thing itself, such as Edit, on the same line as its name. */
  actions?: React.ReactNode;
}) {
  const def = typeof module === "string" ? MODULES[module] : module;
  const family = def && "family" in def ? def.family : null;
  const Icon = def?.icon;

  // One line: the way back, the name, and what you can do with it.
  if (back) {
    return (
      <header className="flex items-start gap-1 pb-1">
        <Link href={back.href} aria-label={`Back to ${back.label}`} className="press -ml-3 grid size-11 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface-2 hover:text-text">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="min-w-0 flex-1 py-2 font-display text-xl leading-7 font-bold text-pretty break-words">{title ?? def?.label}</h1>
        {actions ? <div className="flex shrink-0 items-center">{actions}</div> : null}
      </header>
    );
  }

  return (
    <header className="flex min-h-11 items-center justify-between gap-3 pt-1 pb-1">
      <div className="flex min-w-0 items-center gap-2">
        {Icon ? <Icon
          className={`size-5 shrink-0 ${family ? "" : "text-accent"}`}
          style={family ? { color: `var(--f-${family})` } : undefined}
          aria-hidden
        /> : null}
        <h1 className="font-display text-2xl font-bold">{title ?? def?.label}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">{actions}<MenuButton /></div>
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
