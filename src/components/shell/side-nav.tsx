import Link from "next/link";
import { CircleUserRound, Compass, Home, Info, Settings } from "lucide-react";
import { FAMILIES, FAMILY_ORDER, lens, MODULES, MODULES_BY_FAMILY, type ModuleDef } from "@/config/modules";
import { cn } from "@/lib/cn";

type Row = { href: string; label: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; token?: string };
const section = (m: ModuleDef): Row => ({ href: m.href, label: m.label, icon: m.icon, token: FAMILIES[m.family].token });

/** The pages you go to, once each. Events are in Calendar, Storage is in Settings, and the research is in the guide. */
const GROUPS: { title?: string; rows: Row[] }[] = [
  { rows: [{ href: "/", label: "Home", icon: Home }, lens("calendar"), lens("overview"), lens("stats")] },
  { title: "Goals and streaks", rows: [lens("goals"), section(MODULES.habits), lens("challenges"), lens("levels"), lens("story")] },
  { title: "Sections", rows: FAMILY_ORDER.flatMap((f) => MODULES_BY_FAMILY[f]).filter((m) => m.key !== "events" && m.key !== "habits").map(section) },
  { title: "Atlas", rows: [{ href: "/settings", label: "Settings", icon: Settings }, { href: "/guide", label: "Setup guide", icon: Compass }, { href: "/settings/about", label: "About", icon: Info }] },
];
const HREFS = GROUPS.flatMap((g) => g.rows.map((r) => r.href));

/** The sidebar's insides: every page, grouped, and you at the bottom, where a thumb rests. */
export function SideNav({ pathname, appName, userLabel, unused }: { pathname: string; appName: string; userLabel: string; /** Parts with nothing in them yet, which wait on Track. */ unused: string[] }) {
  // The closest page wins, so About doesn't light Settings too.
  const here = HREFS.filter((h) => pathname === h || (h !== "/" && pathname.startsWith(`${h}/`))).sort((a, b) => b.length - a.length)[0];
  return (
    <>
      <p className="px-5 pt-5 pb-2 font-display text-2xl font-bold">{appName}</p>
      <nav aria-label="All pages" className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-2 pb-4">
        {GROUPS.map(({ title, rows }) => (
          <div key={title ?? "top"}>
            {title ? <p className="px-3 pb-1 font-display text-base font-semibold">{title}</p> : null}
            <ul>
              {rows.filter((r) => r.href === here || !unused.includes(r.href)).map(({ href, label, icon: Icon, token }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={href === here ? "page" : undefined}
                    className={cn("flex min-h-12 items-center gap-3 rounded-card px-3 text-[0.9375rem] transition-colors lg:min-h-10", href === here ? "bg-accent font-semibold text-accent-ink" : "text-text-secondary hover:bg-surface-2 hover:text-text")}
                  >
                    <Icon className="size-5 shrink-0" style={token && href !== here ? { color: `var(--f-${token})` } : undefined} />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {/* On a phone the way to close the menu sits beside this. */}
      <div className="border-t border-border pr-14 lg:pr-0"><Link href="/settings" className="flex min-h-16 items-center gap-3 pl-5 hover:bg-surface-2">
        <CircleUserRound className="size-7 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0">
          <span className="block truncate text-[0.9375rem] font-semibold">{userLabel}</span>
          <span className="block text-[0.8125rem] text-text-muted">Your settings</span>
        </span>
      </Link></div>
    </>
  );
}
