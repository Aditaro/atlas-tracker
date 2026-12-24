"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { POLICIES_FOR, POLICY_DESC, POLICY_NAME } from "@/lib/fitness/progression";
import type { ProgressionPolicy } from "@/lib/fitness/sets";
import { newId } from "@/lib/ids";

/**
 * Name it, choose how the weights move, then add exercises in the editor.
 *
 * Split in two on purpose: naming is one decision and building the list is
 * another, and a single form that did both would open on an empty list with
 * nothing to anchor it.
 */
export function NewRoutine() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [policy, setPolicy] = useState<ProgressionPolicy>("linear");
  // Held so a retry after a failure reuses the same id.
  const [id] = useState(() => newId());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const response = await fetch("/api/fitness/routines", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, name, progressionPolicy: policy }),
    }).catch(() => null);

    if (response?.ok) {
      router.push(`/fitness/routines/${id}/edit`);
      router.refresh();
      return;
    }

    const body = await response?.json().catch(() => null);
    setError(body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return (
    <form onSubmit={create} className="mt-4 space-y-3">
      <Card className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Name</span>
          <input
            required
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Upper A"
            className="h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
        </label>

        <div>
          <span className="mb-1 block text-sm font-medium">
            How the weights move
          </span>
          <div className="flex flex-wrap gap-2">
            {POLICIES_FOR.reps.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPolicy(option)}
                aria-pressed={policy === option}
                className={cn(
                  "rounded-full border px-3 py-2 text-xs",
                  policy === option
                    ? "border-transparent bg-text text-bg"
                    : "border-border bg-surface-2 text-text-secondary hover:bg-surface-3",
                )}
              >
                {POLICY_NAME[option]}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-text-muted">{POLICY_DESC[policy]}</p>
          <p className="mt-1 text-xs text-text-muted">
            You can override this per exercise later.
          </p>
        </div>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full"
        disabled={pending || name.trim() === ""}
      >
        {pending ? "Creating…" : "Add exercises"}
      </Button>
    </form>
  );
}
