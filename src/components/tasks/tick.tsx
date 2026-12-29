import { Check } from "lucide-react";

/** The ring you tick. Looks 24px, takes a finger. */
export function Tick({ title, onTick }: { title: string; onTick: () => void }) {
  return (
    <button type="button" onClick={onTick} aria-label={`Mark "${title}" done`} className="press relative grid size-6 shrink-0 place-items-center rounded-full border-2 border-tasks text-transparent after:absolute after:-inset-2.5 hover:text-tasks">
      <Check className="size-3.5" strokeWidth={3} aria-hidden />
    </button>
  );
}
