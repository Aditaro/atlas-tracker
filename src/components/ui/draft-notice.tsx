import { Button } from "@/components/ui/button";

export function DraftNotice({ restored, onDiscard }: { restored: "" | "same" | "changed"; onDiscard: () => void }) {
  if (!restored) return null;
  return (
    <p role="status" className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 p-3 text-sm">
      <span>Brought back what you hadn&apos;t saved.{restored === "changed" ? " The saved version has changed since, and saving this replaces it." : ""}</span>
      <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>Discard it</Button>
    </p>
  );
}
