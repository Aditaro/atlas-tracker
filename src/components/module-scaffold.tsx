import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MenuButton } from "@/components/shell/menu-drawer";
import { MODULES, type LensDef, type ModuleKey } from "@/config/modules";

/** The top of every page: its name, and the menu or the way back. */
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
        <h1 className="min-w-0 flex-1 py-1.5 font-display text-[1.375rem] leading-8 font-bold text-pretty break-words">{title ?? def?.label}</h1>
        {actions ? <div className="flex shrink-0 items-center">{actions}</div> : null}
      </header>
    );
  }

  return (
    <header className="flex min-h-11 items-center justify-between gap-3 pt-1 pb-1">
      <div className="flex min-w-0 items-center gap-2.5">
        {Icon ? <Icon
          className={`size-6 shrink-0 ${family ? "" : "text-accent"}`}
          style={family ? { color: `var(--f-${family})` } : undefined}
          aria-hidden
        /> : null}
        <h1 className="min-w-0 font-display text-2xl leading-8 font-bold min-[25rem]:text-[1.75rem]">{title ?? def?.label}</h1>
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
  /** Right-hand value. Read in columns. */
  value?: string;
};
