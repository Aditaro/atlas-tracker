import { CountUp } from "@/components/ui/count-up";
import { Card } from "@/components/ui/card";
import { Meter } from "@/components/ui/rows";
import type { Vitality } from "@/lib/vitality";

const SAYS = { strong: "Your routine has been supporting you.", steady: "A steady base is taking shape.", building: "Small returns are how a routine comes back." };

/** How the last seven days went, all habits together. The one thing the Habits page is about. */
export function VitalityCard({ vitality }: { vitality: Vitality | null }) {
  if (!vitality) return null;
  return (
    <Card className="cut-card mt-4 bg-[light-dark(var(--surface),var(--surface-2))]">
      <h2 className="text-base font-semibold">Vitality</h2>
      <div className="mt-2 flex items-end gap-4">
        <span data-numeric className="font-display text-[3.5rem] leading-[0.85] font-bold"><CountUp>{vitality.score}</CountUp><span className="text-2xl">%</span></span>
        <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-pretty">{SAYS[vitality.label]}</p>
      </div>
      <div className="mt-4"><Meter filled={vitality.score} of={100} label={`Vitality ${vitality.score}%`} className="bg-habits" /></div>
      <p className="mt-2.5 text-[0.8125rem] text-text-secondary">You kept {vitality.completed} of the {vitality.scheduled} due in the last week.</p>
    </Card>
  );
}
