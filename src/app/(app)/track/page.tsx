import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { FAMILIES, FAMILY_ORDER, LENSES, MODULES_BY_FAMILY } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { getModuleGlances } from "@/lib/queries/home";
import { userToday } from "@/lib/queries/today";
import { settle } from "@/lib/settle";

export const metadata = { title: "Track" };

/** Challenges are logged daily like a habit, so they sit with them here as well as under Review. */
const CHALLENGES = LENSES.filter((l) => l.key === "challenges").map((l) => ({ ...l, addHref: "/challenges/new" }));

/** Every module, grouped the same way everywhere, each with where it stands and a plus to add. */
export default async function TrackPage() {
  const user = await requireUser();
  const glances = (await settle("glances", getModuleGlances(user.id, userToday(user.timezone)))) ?? null;
  return (
    <div className="space-y-6">
      <header className="pt-2">
        <h1 className="font-display text-3xl font-bold">Track</h1>
      </header>
      {FAMILY_ORDER.map((family) => (
        <section key={family} aria-labelledby={`family-${family}`}>
          <h2 id={`family-${family}`} className="mb-2 text-sm font-semibold text-text-secondary">{FAMILIES[family].label}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
            {[...MODULES_BY_FAMILY[family], ...(family === "habits" ? CHALLENGES : [])].map((m) => (
              <li key={m.key} className="flex items-stretch">
                <Link href={m.href} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 pl-4 transition-colors hover:bg-surface-2">
                  <m.icon className="size-5 shrink-0" style={{ color: `var(--f-${family})` }} aria-hidden />
                  <span className="flex-1 text-sm font-medium">{m.label}</span>
                  <span className="truncate text-xs text-text-muted">{glances ? glances[m.key] ?? "Not started" : ""}</span>
                  <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
                </Link>
                <Link href={m.addHref ?? `${m.href}/new`} aria-label={`Add to ${m.label}`} className="press grid w-14 shrink-0 place-items-center text-text-secondary hover:bg-surface-2 hover:text-text"><Plus className="size-5" /></Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
