import { HeartPulse } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { Vitality } from "@/lib/vitality";

export function VitalityCard({ vitality }: { vitality: Vitality | null }) {
  if (!vitality) return null;
  const wording = vitality.label === "strong" ? "Your routine has been supporting you." : vitality.label === "steady" ? "A steady base is taking shape." : "Small returns are how a routine comes back.";
  return <Card className="mt-4"><div className="flex items-start gap-3"><HeartPulse className="mt-0.5 size-5 text-habits" aria-hidden /><div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-3"><h2 className="text-sm font-semibold">Vitality</h2><span data-numeric className="font-display text-lg font-bold text-habits">{vitality.score}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-3" aria-label={`Vitality ${vitality.score}%`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={vitality.score}><div className="h-full rounded-full bg-habits" style={{ width: `${vitality.score}%` }} /></div><p className="mt-2 text-xs text-text-muted">{wording} {vitality.completed} of {vitality.scheduled} scheduled habits in the last week.</p></div></div></Card>;
}
