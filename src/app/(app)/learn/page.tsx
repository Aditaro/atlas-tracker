import { ExternalLink } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { CardHeader } from "@/components/ui/card";
import { RESEARCH } from "@/content/research";

export const metadata = { title: "The research" };

/** The studies the design follows: what each found first, then what Atlas does about it, then where to read it. */
export default function LearnPage() {
  return (
    <div className="max-w-[38rem]">
      <ModuleHeader title="The research" />
      <p className="mt-1 text-[0.9375rem] leading-relaxed text-text-secondary">The studies and guides behind how Atlas works. Each link opens in your browser. Some papers show only a summary for free.</p>
      <div className="panels mt-6 space-y-4">
        {RESEARCH.map(({ heading, sources }) => (
          <section key={heading}>
            <CardHeader title={heading} />
            <div className="divide-y divide-border">
              {sources.map((s) => (
                <article key={s.url} className="py-5 first:pt-1 last:pb-0">
                  <p className="text-base leading-relaxed text-pretty">{s.found}</p>
                  {s.atlas ? <p className="mt-2 text-[0.9375rem] leading-relaxed text-pretty text-text-secondary"><strong className="font-semibold text-accent">In Atlas.</strong> {s.atlas}</p> : null}
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Read ${s.title}`} className="mt-2 block py-2 text-[0.8125rem] leading-snug text-text-muted hover:text-text"><span className="font-medium text-text-secondary underline decoration-border-strong underline-offset-4">{s.title}</span><ExternalLink className="ml-1.5 inline size-3.5" aria-hidden /><span className="mt-1 block">{s.by}</span></a>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
