"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function ClearLogButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function clear() {
    setPending(true);
    const response = await fetch("/api/diagnostics", { method: "DELETE" }).catch(() => null);
    if (response?.ok) router.refresh();
    setPending(false);
  }

  return (
    <Button type="button" size="sm" variant="surface" disabled={pending} onClick={clear}>
      {pending ? "Clearing…" : "Clear log"}
    </Button>
  );
}
