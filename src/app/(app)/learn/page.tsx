import { ExternalLink } from "lucide-react";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { RESEARCH } from "@/content/research";

export const metadata = { title: "The research" };

/** The studies the design follows: what each found, and what Atlas does about it. */
export default function LearnPage() {
  return (
    <div className="space-y-6">
      <div>
        <ModuleHeader title="The research" />
        <p className="mt-1 text-sm text-text-secondary">The studies and guides behind how Atlas works. Each link opens in your browser. Some papers show only a summary for free.</p>
      </div>
      {RESEARCH.map(({ heading, sources }) => (
        <section key={heading} className="space-y-3">
          <h2 className="text-sm font-semibold text-text-secondary">{heading}</h2>
          {sources.map((s) => (
            <Card key={s.url} className="space-y-2 text-sm">
              <h3 className="font-semibold text-pretty">{s.title}</h3>
              <p className="text-xs text-text-muted">{s.by}</p>
              <p className="text-text-secondary"><strong className="font-medium text-text">What it found.</strong> {s.found}</p>
              {s.atlas ? <p className="text-text-secondary"><strong className="font-medium text-text">In Atlas.</strong> {s.atlas}</p> : null}
              <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Read ${s.title}`} className="inline-flex min-h-11 items-center gap-1.5 text-accent hover:underline">Read it<ExternalLink className="size-3.5" aria-hidden /></a>
            </Card>
          ))}
        </section>
      ))}
    </div>
  );
}
