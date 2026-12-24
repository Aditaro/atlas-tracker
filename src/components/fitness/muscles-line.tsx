import { PersonStanding } from "lucide-react";

/** "Works Chest, Triceps, Shoulders", or nothing at all when nothing was recognised. */
export function MusclesLine({ muscles }: { muscles: readonly string[] }) {
  return (
    <p role="status" className="flex items-center gap-1.5 text-sm text-text-secondary empty:hidden">
      {muscles.length ? <><PersonStanding className="size-4 shrink-0 text-body" aria-hidden />Works {muscles.join(", ")}</> : null}
    </p>
  );
}
