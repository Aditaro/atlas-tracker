"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import dynamic from "next/dynamic";
import {
  BarChart3,
  Home,
  LayoutGrid,
  ListChecks,
  LogOut,
  Plus,
  CalendarDays,
  Settings,
} from "lucide-react";
import {
  FAMILIES,
  FAMILY_ORDER,
  LENSES,
  MODULES,
  MODULES_BY_FAMILY,
} from "@/config/modules";
import { cn } from "@/lib/cn";

/** Fetched the first time the plus is tapped, so no page carries it. */
const QuickSheet = dynamic(() => import("@/components/shell/quick-sheet"), { ssr: false });

/** Always visible, on every viewport. */
const PRIMARY = [
  { href: "/", label: "Today", icon: Home },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/stats", label: "Stats", icon: BarChart3 },
];

/** The phone bar: what to do now, every module, add, when, and how it is going. */
const PHONE = [
  { href: "/", label: "Home", icon: Home },
  { href: "/track", label: "Track", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/more", label: "Review", icon: LayoutGrid },
];
const MODULE_PATHS = Object.values(MODULES).map((m) => m.href).filter((h) => h !== "/calendar");
const REVIEW_PATHS = ["/more", "/settings", "/guide", "/stats", ...LENSES.map((l) => l.href)].filter((h) => h !== "/calendar" && h !== "/challenges");

/** The tab a page belongs to stays lit however deep you go, so you always know where you are. */
function phoneTab(pathname: string) {
  const under = (paths: string[]) => paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (under(REVIEW_PATHS)) return "/more";
  if (under(["/calendar"])) return "/calendar";
  if (under(["/track", "/challenges", ...MODULE_PATHS])) return "/track";
  return "/";
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({
  children,
  appName,
  userLabel,
}: {
  children: React.ReactNode;
  appName: string;
  userLabel: string;
}) {
  const pathname = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  const tab = phoneTab(pathname);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Desktop sidebar. Hidden on phones, where the bottom bar takes over. */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-16 items-center px-5">
          <Link href="/" className="font-display text-lg font-bold">
            {appName}
          </Link>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
          <ul className="space-y-0.5">
            {PRIMARY.map((item) => (
              <NavRow key={item.href} {...item} active={isActive(pathname, item.href)} />
            ))}
          </ul>

          <div>
            <p className="px-3 pb-1.5 text-xs font-semibold text-text-muted">
              Log
            </p>
            <ul className="space-y-0.5">
              {FAMILY_ORDER.flatMap((familyKey) =>
                // Calendar already has a primary navigation slot. Keeping
                // Events here too made desktop navigation say the same thing
                // twice and obscured the distinction between logging and
                // reviewing a date.
                MODULES_BY_FAMILY[familyKey]
                  .filter((m) => m.key !== "events")
                  .map((m) => (
                  <NavRow
                    key={m.key}
                    href={m.href}
                    label={m.label}
                    icon={m.icon}
                    token={FAMILIES[familyKey].token}
                    active={isActive(pathname, m.href)}
                  />
                )),
              )}
            </ul>
          </div>

          <div>
            <p className="px-3 pb-1.5 text-xs font-semibold text-text-muted">
              Look
            </p>
            <ul className="space-y-0.5">
              {LENSES.filter((l) => l.href !== "/calendar").map((lens) => (
                <NavRow
                  key={lens.key}
                  href={lens.href}
                  label={lens.label}
                  icon={lens.icon}
                  active={isActive(pathname, lens.href)}
                />
              ))}
            </ul>
          </div>
        </nav>

        <div className="border-t border-border p-3">
          <p className="truncate px-2 pb-2 text-xs text-text-muted">
            {userLabel}
          </p>
          <Link
            href="/settings"
            className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-2 hover:text-text"
          >
            <Settings className="size-4" />
            Settings
          </Link>
          <form action="/api/auth/logout" method="post">
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-2 hover:text-text"
            >
              <LogOut className="size-4" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-28 lg:px-8 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Phone bottom bar. Thumb-reachable; the add button sits dead centre. */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="grid grid-cols-5">
          {PHONE.slice(0, 2).map((item) => <TabItem key={item.href} {...item} active={tab === item.href} />)}

          <li className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              aria-label="Fill in today"
              className="-mt-4 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg transition-transform active:scale-90"
            >
              <Plus className={`size-6 transition-transform duration-200 ${addOpen ? "rotate-45" : ""}`} />
            </button>
          </li>

          {PHONE.slice(2).map((item) => <TabItem key={item.href} {...item} active={tab === item.href} />)}
        </ul>
      </nav>

      {addOpen ? <QuickSheet onClose={() => setAddOpen(false)} /> : null}
    </div>
  );
}

function NavRow({
  href,
  label,
  icon: Icon,
  token,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  token?: string;
  active: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
          active
            ? "bg-surface-2 font-medium text-text"
            : "text-text-secondary hover:bg-surface-2 hover:text-text",
        )}
      >
        <Icon
          className="size-4 shrink-0"
          style={token ? { color: `var(--f-${token})` } : undefined}
        />
        {label}
      </Link>
    </li>
  );
}

function TabItem({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "press flex h-16 flex-col items-center justify-center gap-1 text-xs",
          active ? "font-medium text-accent" : "text-text-muted",
        )}
      >
        <Icon className="size-5" />
        {label}
      </Link>
    </li>
  );
}
