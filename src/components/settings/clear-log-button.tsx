"use client";

import { Button } from "@/components/ui/button";
import { useAct } from "@/components/ui/use-act";

export function ClearLogButton() {
  const { act, pending } = useAct();

  return (
    <Button type="button" size="sm" variant="surface" disabled={pending} onClick={() => void act("/api/diagnostics", "DELETE")}>
      {pending ? "Clearing…" : "Clear log"}
    </Button>
  );
}
