"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { jsonRequest } from "@/lib/api-client";

export const INPUT_CLASS = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

/** Run a write, refresh the page on success, and keep a readable error on failure. */
export function useAct() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A ref, not state: two taps in one frame both see the old state, and would save twice.
  const inFlight = useRef(false);
  async function act(url: string, method: string, body?: unknown, after?: () => void, conflict?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    const r = await jsonRequest(url, method, body);
    inFlight.current = false;
    setPending(false);
    if (r.ok) { setError(null); after?.(); router.refresh(); }
    else setError((r.status === 409 && (conflict ?? r.body?.error)) || "That didn't save. Check the form and try again.");
  }
  return { act, error, pending };
}

export const FormError = ({ error }: { error: string | null }) =>
  error ? <p role="alert" className="text-sm text-critical">{error}</p> : null;
