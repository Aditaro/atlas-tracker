import { ModuleHeader } from "@/components/module-scaffold";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { LENSES, MODULES, type ModuleKey } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { GUIDE_SECTIONS } from "@/lib/guide";
import { getSetupSteps } from "@/lib/queries/setup";

export const metadata = { title: "Setup guide" };

/** Label and icon for a guide section: a module if there is one, otherwise a lens. */
function sectionHead(key: string) {
  if (key in MODULES) return MODULES[key as ModuleKey];
  return LENSES.find((lens) => lens.key === key);
}

export default async function GuidePage() {
  const user = await requireUser();
  const onPhone = process.env.ATLAS_DEVICE === "phone";
  const steps = await getSetupSteps(user.id), done = steps.filter((s) => s.done).length;
  const tips = [
    ["Log anything", "Tap + at the bottom, from any page. Home also has one-tap buttons for the usual things."],
    ["Find anything", "Track lists every part of Atlas. Calendar shows each day's events and plans. Review holds goals, stats and settings."],
    ["Keep a streak", "Log one thing a day, of any kind, and the count on Home goes up."],
    ["Fix a mistake", "Tap a habit again to untick it. Regular payments have an Undo. Everything else opens to edit or delete."],
    ...(onPhone ? [["Keep a copy", "Atlas backs itself up on this phone each day you use it. Now and then, save a file somewhere else too, from Settings."]] : []),
  ];
  return (
    <div className="space-y-6">
      <div>
        <ModuleHeader title="Setup guide" />
        <p className="mt-1 text-text-secondary">{done === steps.length ? "All set up." : "Do these in any order, and skip what you don't need. Each one ticks itself."}</p>
      </div>

      <section aria-labelledby="steps">
        <h2 id="steps" className="mb-2 flex items-baseline justify-between text-sm font-semibold text-text-secondary">Set up<span data-numeric className="text-xs font-normal text-text-muted">{done} of {steps.length} done</span></h2>
        <Card className="p-0">
          <ul className="divide-y divide-border">
            {steps.map((s) => (
              <li key={s.key}>
                <Link href={s.href} className="press flex min-h-16 items-center gap-3 px-4 py-3">
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${s.done ? "border-good bg-good text-surface" : "border-border"}`}>{s.done ? <Check className="size-3.5" strokeWidth={3.5} aria-label="Done" /> : null}</span>
                  <span className="min-w-0 flex-1"><span className={`block text-sm font-medium ${s.done ? "text-text-secondary" : ""}`}>{s.title}</span><span className="block text-xs text-text-muted">{s.why}</span></span>
                  <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section aria-labelledby="can">
        <h2 id="can" className="mb-2 text-sm font-semibold text-text-secondary">What you can do</h2>
        <div className="space-y-3">
          {GUIDE_SECTIONS.map((section) => {
            const head = sectionHead(section.key);
            if (!head) return null;
            const Icon = head.icon;
            return (
              <Card key={section.key} className="p-0">
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                    <Icon className="size-5 shrink-0 text-accent" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{head.label}</span>
                      <span className="block text-xs text-text-muted">{section.summary}</span>
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-text-muted transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="space-y-3 border-t border-border px-4 py-4">
                    {section.can.map((line) => (
                      <p key={line} className="text-sm text-text-secondary">{line}</p>
                    ))}
                    <ul className="space-y-1">
                      {section.examples.map((example) => (
                        <li key={example.href + example.label}>
                          <Link href={example.href} className="inline-flex min-h-11 items-center text-sm text-accent underline-offset-4 hover:underline">
                            {example.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="how">
        <h2 id="how" className="mb-2 text-sm font-semibold text-text-secondary">How things work</h2>
        <Card><dl className="space-y-4">{tips.map(([term, text]) => <div key={term}><dt className="text-sm font-medium">{term}</dt><dd className="mt-0.5 text-sm text-text-secondary">{text}</dd></div>)}</dl></Card>
      </section>

      <Link href="/" className={`${buttonVariants({ variant: "primary", size: "lg" })} w-full`}>Go to Home</Link>
    </div>
  );
}
