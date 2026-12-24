"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Delete, with one confirmation step.
 *
 * Unlike habits this is a real delete — nothing hangs off a transaction, and a
 * mistyped expense is a mistake to erase rather than history to keep. A
 * transfer takes both its legs with it, and the button says so before you
 * press it, not after.
 */
export function DeleteTransaction({
  id,
  isTransfer,
}: {
  id: string;
  isTransfer: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);

    const response = await fetch(`/api/finance/transactions/${id}`, {
      method: "DELETE",
    }).catch(() => null);

    if (response?.ok) {
      router.push("/finance");
      router.refresh();
      return;
    }

    setError("That didn't delete. Check your connection.");
    setPending(false);
  }

  if (!confirming) {
    return (
      <div className="mt-6">
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          <Trash2 className="size-4" />
          Delete
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-card border border-border bg-surface p-4">
      <p className="text-sm">
        {isTransfer
          ? "Delete both sides of this transfer? Both balances go back to where they were."
          : "Delete this? The balance goes back to where it was."}
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-critical">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex gap-2">
        <Button variant="danger" size="sm" onClick={remove} disabled={pending}>
          {pending ? "Deleting…" : "Delete"}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
