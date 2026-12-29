import { Meter } from "@/components/ui/rows";

/** An opponent's health, 0 to 1. `cuts` is how many strikes it takes, so each one you land empties a cut. */
export function HealthBar({ of, health, cuts = 12 }: { of: string; health: number; cuts?: number }) {
  return <div className="mt-2.5"><Meter filled={Math.round(health * cuts * 100) / 100} of={cuts} label={`${of}'s health`} className="bg-text transition-[width] duration-300 ease-out" /></div>;
}
