import Link from "next/link";
import { CircleUserRound, Compass, GraduationCap, Home, Info, Settings } from "lucide-react";
import { FAMILIES, FAMILY_ORDER, lens, MODULES, MODULES_BY_FAMILY, type ModuleDef } from "@/config/modules";
import { cn } from "@/lib/cn";

type Row = { href: string; label: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; token?: string };
const section = (m: ModuleDef): Row => ({ href: m.href, label: m.label, icon: m.icon, token: FAMILIES[m.family].token });

/** Every page there is, once each. Events are in Calendar. */
const GROUPS: { title?: string; rows: Row[] }[] = [
  { rows: [{ href: "/", label: "Home", icon: Home }, lens("calendar"), lens("overview"), lens("stats")] },
  { title: "Goals and streaks", rows: [lens("goals"), section(MODULES.habits), lens("challenges"), lens("levels"), lens("story")] },
  { title: "Sections", rows: FAMILY_ORDER.flatMap((f) => MODULES_BY_FAMILY[f]).filter((m) => m.key !== "events" && m.key !== "habits").map(section) },
  { title: "Learn", rows: [{ href: "/guide", label: "Setup guide", icon: Compass }, { href: "/learn", label: "The research", icon: GraduationCap }] },
  { title: "Atlas", rows: [{ href: "/settings", label: "Settings", icon: Settings }, lens("storage"), { href: "/settings/about", label: "About", icon: Info }] },
];
const HREFS = GROUPS.flatMap((g) => g.rows.map((r) => r.href));

/** The sidebar's insides: you at the top, then every page, grouped. */
export function SideNav({ pathname, appName, userLabel }: { pathname: string; appName: string; userLabel: string }) {
  // The closest page wins, so About doesn't light Settings too.
  const here = HREFS.filter((h) => pathname === h || (h !== "/" && pathname.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];
  return (
    <>
      <Link href="/settings" className="mr-12 flex min-h-16 items-center gap-3 px-5 lg:mr-0">
        <CircleUserRound className="size-7 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{userLabel}</span>
          <span className="block text-xs text-text-muted">{appName}</span>
        </span>
      </Link>
      <nav aria-label="All pages" className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-2">
        {GROUPS.map(({ title, rows }) => (
          <div key={title ?? "top"}>
            {title ? <p className="px-3 pb-1.5 text-xs font-semibold text-text-muted">{title}</p> : null}
            <ul className="space-y-0.5">
              {rows.map(({ href, label, icon: Icon, token }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={href === here ? "page" : undefined}
                    className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors lg:min-h-9", href === here ? "bg-surface-2 font-medium text-text" : "text-text-secondary hover:bg-surface-2 hover:text-text")}
                  >
                    <Icon className="size-4 shrink-0" style={token ? { color: `var(--f-${token})` } : undefined} />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
