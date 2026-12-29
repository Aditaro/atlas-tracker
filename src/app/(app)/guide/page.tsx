import Link from "next/link";
import { Bell, Check, ChevronDown, ChevronRight, CircleHelp, GraduationCap, type LucideIcon } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { chip } from "@/components/ui/chip";
import { Meter, Row, Rows, Tile } from "@/components/ui/rows";
import { LENSES, MODULES, type ModuleKey } from "@/config/modules";
import { requireUser } from "@/lib/auth";
import { GUIDE_GROUPS, HELP, PLACES, PLANS, TYPED, type GuideLink } from "@/lib/guide";
import { getSetupSteps } from "@/lib/queries/setup";

export const metadata = { title: "Setup guide" };

/** Label and icon for a part: a module if there is one, otherwise a lens. */
function headOf(key: string): { label: string; icon: LucideIcon; family?: string } {
  if (key in MODULES) return MODULES[key as ModuleKey];
  return LENSES.find((lens) => lens.key === key) ?? { label: "Reminders", icon: Bell };
}

const JUMPS = [["setup", "Set up"], ["places", "Where things are"], ["typing", "The +"], ["plans", "Whole examples"], ["parts", "Every part"], ["help", "Help"]];

export default async function GuidePage() {
  const user = await requireUser();
  const onPhone = process.env.ATLAS_DEVICE === "phone";
  const steps = await getSetupSteps(user.id), done = steps.filter((s) => s.done).length, next = steps.find((s) => !s.done);
  return (
    <div className="panels space-y-4">
      <div>
        <ModuleHeader title="Setup guide" />
        <Card className="cut-card mt-3 space-y-3 p-5">
          <p data-numeric className="font-display text-[1.75rem] leading-tight font-bold">{done} of {steps.length} done</p>
          <Meter filled={done} of={steps.length} label="Setup" />
          <p className="text-[0.9375rem] text-pretty text-text-secondary">{next ? "Set up two or three things you care about now. The rest can wait, and each one ticks itself." : "All set up. The rest of this page is here whenever you need it."}</p>
          {next ? <Link href={next.href} className={buttonVariants({ variant: "primary", size: "lg", className: "w-full" })}>{next.title}</Link> : null}
        </Card>
        <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-2">{JUMPS.map(([id, label]) => <a key={id} href={`#${id}`} className={chip(false)}>{label}</a>)}</nav>
      </div>

      <section id="setup" aria-label="Set up" className="scroll-mt-4">
        <CardHeader title="Set up" />
        <Rows className="-my-2">
          {steps.map((s) => (
            <li key={s.key}>
              <Link href={s.href} className="press flex min-h-16 items-center gap-3 py-2.5">
                <span className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${s.done ? "border-good bg-good text-bg" : "border-border-strong"}`}>{s.done ? <Check className="size-4" strokeWidth={3.5} aria-label="Done" /> : null}</span>
                <span className="min-w-0 flex-1"><span className={`block text-[0.9375rem] font-medium ${s.done ? "text-text-muted" : ""}`}>{s.title}</span>{s.done ? null : <span className="block text-[0.8125rem] text-pretty text-text-muted">{s.why}</span>}</span>
                <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </Rows>
      </section>

      <section id="places" aria-label="Where things are" className="scroll-mt-4">
        <CardHeader title="Where things are" />
        <dl className="max-w-[38rem] space-y-4">{PLACES.map(([name, text]) => <div key={name}><dt className="text-[0.9375rem] font-semibold">{name}</dt><dd className="mt-0.5 text-[0.9375rem] leading-relaxed text-pretty text-text-secondary">{text}</dd></div>)}</dl>
      </section>

      <section id="typing" aria-label="Just type it" className="scroll-mt-4">
        <CardHeader title="Just type it" />
        <p className="max-w-[38rem] text-[0.9375rem] leading-relaxed text-pretty text-text-secondary">Tap the + and write a line the way you&apos;d say it. Atlas shows what it understood, with other choices beside it. Nothing is saved until you tap.</p>
        <ul className="mt-3 divide-y divide-border">
          {TYPED.map((t) => <li key={t.line} className="py-2.5"><span className="block font-display text-base font-semibold">{t.line}</span><span className="block text-[0.8125rem] text-text-muted">{t.means}</span></li>)}
        </ul>
      </section>

      <section id="plans" aria-label="Whole examples" className="scroll-mt-4">
        <CardHeader title="Whole examples" />
        <div className="-my-2 divide-y divide-border">
          {PLANS.map((plan) => (
            <Fold key={plan.title} title={plan.title} about={plan.about}>
              <Steps steps={plan.steps} />
            </Fold>
          ))}
        </div>
      </section>

      {GUIDE_GROUPS.map((group, i) => (
        <section key={group.title} id={i ? undefined : "parts"} aria-label={group.title} className="scroll-mt-4">
          <CardHeader title={group.title} />
          <div className="-my-2 divide-y divide-border">
            {group.parts.map((part) => {
              const head = headOf(part.key);
              return (
                <Fold key={part.key} title={head.label} about={part.summary} lead={<Tile icon={head.icon} family={head.family} />}>
                  <Steps steps={part.steps.map((text) => ({ text }))} />
                  <h3 className="mt-5 text-[0.8125rem] font-normal text-text-muted">Good to know</h3>
                  <ul className="mt-1 space-y-2">{part.more.map((line) => <li key={line} className="text-[0.9375rem] leading-relaxed text-pretty text-text-secondary">{line}</li>)}</ul>
                  <h3 className="mt-5 text-[0.8125rem] font-normal text-text-muted">Try it</h3>
                  <ul>{part.examples.map((link) => <li key={link.href}><To {...link} /></li>)}</ul>
                </Fold>
              );
            })}
          </div>
        </section>
      ))}

      <section id="help" aria-label="Help" className="scroll-mt-4">
        <CardHeader title="Help" />
        <div className="-my-2 divide-y divide-border">
          {HELP.filter((h) => onPhone || !h.phone).map((h) => (
            <Fold key={h.ask} title={h.ask}>
              <p className="text-[0.9375rem] leading-relaxed text-pretty text-text-secondary">{h.answer}</p>
              {h.link ? <To {...h.link} /> : null}
            </Fold>
          ))}
        </div>
      </section>

      <section aria-label="More to read">
        <CardHeader title="More to read" />
        <Rows className="-my-2">
          <Row href="/learn" lead={<Tile icon={GraduationCap} />} title="The research" detail="The studies behind how Atlas works" />
          <Row href="/settings/about" lead={<Tile icon={CircleHelp} />} title="About Atlas" detail="Its version, and a debug log" />
        </Rows>
      </section>

      <Link href="/" className={`${buttonVariants({ size: "lg" })} w-full`}>Go to Home</Link>
    </div>
  );
}

/** One line that opens into the detail. */
function Fold({ title, about, lead, children }: { title: string; about?: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-2.5">
        {lead}
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-medium">{title}</span>
          {about ? <span className="block text-[0.8125rem] text-pretty text-text-muted">{about}</span> : null}
        </span>
        <ChevronDown className="size-4 shrink-0 text-text-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="max-w-[38rem] pt-1 pb-5">{children}</div>
    </details>
  );
}

function Steps({ steps }: { steps: { text: string; link?: GuideLink }[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => (
        <li key={step.text} className="flex gap-3">
          <span data-numeric aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold">{i + 1}</span>
          <span className="min-w-0 flex-1 text-[0.9375rem] leading-relaxed text-pretty">{step.text}{step.link ? <span className="block"><To {...step.link} /></span> : null}</span>
        </li>
      ))}
    </ol>
  );
}

const To = ({ href, label }: GuideLink) => <Link href={href} className="inline-flex min-h-11 items-center text-[0.9375rem] font-medium text-accent underline-offset-4 hover:underline">{label}</Link>;
