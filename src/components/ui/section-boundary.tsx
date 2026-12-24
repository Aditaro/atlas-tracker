"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { catchError, type ErrorInfo } from "next/error";

import { reportClientError } from "@/lib/app-log-client";

/** Shown in place of one dashboard section; the rest of the page keeps working. */
export function SectionUnavailable({
  name,
  onRetry,
}: {
  name: string;
  onRetry?: () => void;
}) {
  const router = useRouter();
  return (
    <section
      role="alert"
      className="rounded-card border border-border bg-surface p-4 text-sm"
    >
      <p className="font-medium">{name} couldn&apos;t load</p>
      <p className="mt-1 text-text-muted">
        Everything else is unaffected. Your data is not lost.
      </p>
      <button
        type="button"
        onClick={onRetry ?? (() => router.refresh())}
        className="mt-2 inline-flex min-h-11 items-center rounded-lg px-2 text-xs text-accent hover:bg-surface-2 hover:underline"
      >
        Try again
      </button>
    </section>
  );
}

function SectionFallback({ name }: { name: string }, { error, retry }: ErrorInfo) {
  useEffect(() => {
    console.error(`[section:${name}] failed to render`, error);
    reportClientError(`section:${name}`, error);
  }, [error, name]);

  return <SectionUnavailable name={name} onRetry={() => retry()} />;
}

/** Isolates a render-time failure inside one section from its siblings. */
export const SectionBoundary = catchError(SectionFallback);
