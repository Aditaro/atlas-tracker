"use client";

import { useEffect } from "react";

import { reportClientError } from "@/lib/app-log-client";

/**
 * Catches a failure in any page below the app shell. The layout sits above this
 * boundary, so navigation stays usable and the person can move to another module.
 */
export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest =
    error instanceof Error && "digest" in error
      ? String((error as { digest?: string }).digest ?? "")
      : "";

  useEffect(() => {
    console.error(error);
    reportClientError("page", error, digest || undefined);
  }, [error, digest]);

  return (
    <div role="alert" className="space-y-3 rounded-card border border-border bg-surface p-6">
      <h1 className="font-display text-xl font-bold">This page hit a problem</h1>
      <p className="text-sm text-text-muted">
        Your data is safe. Other areas of the app still work from the menu.
        {digest ? ` Reference: ${digest}.` : ""}
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="min-h-11 rounded-lg bg-accent px-3 text-sm text-accent-ink"
      >
        Try again
      </button>
    </div>
  );
}
