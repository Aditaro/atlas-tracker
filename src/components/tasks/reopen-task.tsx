"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Put a finished task back on the list.
 *
 * The XP goes back with it. Leaving it behind would mean a tick-untick loop
 * mints XP forever, which is the one way a ledger-derived level can still be
 * gamed.
 */
export function ReopenTask({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reopen() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/tasks/${id}/complete?undo=1`, {
      method: "POST",
    }).catch(() => null);

    if (response?.ok) {
      router.refresh();
      return;
    }

    setError("That didn't work. Check your connection.");
    setPending(false);
  }

  return (
    <div className="mt-3">
      <Button size="sm" onClick={reopen} disabled={pending}>
        <Undo2 className="size-4" />
        {pending ? "Putting it back…" : "Put it back"}
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-critical">
          {error}
        </p>
      ) : null}
    </div>
  );
}
