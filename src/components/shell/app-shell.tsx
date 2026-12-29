"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import dynamic from "next/dynamic";
import { CalendarDays, Home, LayoutGrid, ListChecks, LogOut, Plus } from "lucide-react";
import { Moments } from "@/components/moments/moments";
import { MenuDrawer } from "@/components/shell/menu-drawer";
import { SideNav } from "@/components/shell/side-nav";
import { useTodayShare } from "@/components/shell/use-today-share";
import { LENSES, MODULES } from "@/config/modules";
import { cn } from "@/lib/cn";

/** Fetched the first time the plus is tapped, so no page carries it. */
const QuickSheet = dynamic(() => import("@/components/shell/quick-sheet"), { ssr: false });

/** The phone bar: what to do now, every module, add, when, and how it is going. */
const PHONE = [
  { href: "/", label: "Home", icon: Home },
  { href: "/track", label: "Track", icon: ListChecks },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/more", label: "Review", icon: LayoutGrid },
];
const MODULE_PATHS = Object.values(MODULES).map((m) => m.href).filter((h) => h !== "/calendar");
const REVIEW_PATHS = ["/more", "/settings", "/guide", "/learn", "/stats", ...LENSES.map((l) => l.href)].filter((h) => h !== "/calendar" && h !== "/challenges");

/** The tab a page belongs to stays lit however deep you go, so you always know where you are. */
function phoneTab(pathname: string) {
  const under = (paths: string[]) => paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (under(REVIEW_PATHS)) return "/more";
  if (under(["/calendar"])) return "/calendar";
  if (under(["/track", "/challenges", ...MODULE_PATHS])) return "/track";
  return "/";
}

export function AppShell({
  children,
  appName,
  userLabel,
  unused,
  userId,
  timezone,
}: {
  children: React.ReactNode;
  appName: string;
  userLabel: string;
  unused: string[];
  userId: string;
  timezone: string;
}) {
  const pathname = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  const tab = phoneTab(pathname);
  const share = useTodayShare(userId, timezone);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* A wide screen has room for the sidebar; a phone slides the same one in from the profile icon. */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface lg:flex">
        <SideNav pathname={pathname} appName={appName} userLabel={userLabel} unused={unused} />
        <form action="/api/auth/logout" method="post" className="border-t border-border p-3">
          <button type="submit" className="flex w-full items-center gap-3 rounded-card px-3 py-2 text-[0.9375rem] text-text-secondary transition-colors hover:bg-surface-2 hover:text-text">
            <LogOut className="size-4" />
            Sign out
          </button>
        </form>
      </aside>
      <MenuDrawer><SideNav pathname={pathname} appName={appName} userLabel={userLabel} unused={unused} /></MenuDrawer>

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
              aria-describedby={share ? "today-share" : undefined}
              className="relative -mt-4 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg transition-transform active:scale-90"
            >
              {share ? <ShareRing {...share} /> : null}
              <Plus className={`size-6 transition-transform duration-200 ${addOpen ? "rotate-45" : ""}`} />
            </button>
            {share ? <span id="today-share" className="sr-only">{share.done} of {share.all} habits done today</span> : null}
          </li>

          {PHONE.slice(2).map((item) => <TabItem key={item.href} {...item} active={tab === item.href} />)}
        </ul>
      </nav>

      {addOpen ? <QuickSheet onClose={() => setAddOpen(false)} /> : null}
      <Moments userId={userId} />
    </div>
  );
}

/** How much of today is done, as the edge of the plus. Gold once it all is. */
function ShareRing({ done, all }: { done: number; all: number }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className="pointer-events-none absolute -inset-1 -rotate-90 fill-none">
      <circle cx="32" cy="32" r="30.5" strokeWidth="3" className="stroke-surface-3" />
      {done ? <circle cx="32" cy="32" r="30.5" strokeWidth="3" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - done / all} className={`transition-[stroke-dashoffset] duration-300 ${done === all ? "stroke-spark" : "stroke-habits"}`} /> : null}
    </svg>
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
          "press flex h-16 flex-col items-center justify-center gap-0.5 text-xs",
          active ? "font-semibold text-accent" : "text-text-muted",
        )}
      >
        <span className={cn("grid h-7 w-12 place-items-center rounded-card", active && "bg-accent/15")}><Icon className="size-[1.375rem]" /></span>
        {label}
      </Link>
    </li>
  );
}
