"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { jsonRequest } from "@/lib/api-client";

/** Run a write, refresh the page on success, and keep a readable error on failure. */
export function useAct() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A ref, not state: two taps in one frame both see the old state, and would save twice.
  const inFlight = useRef(false);
  async function act(url: string, method: string, body?: unknown, after?: () => void, conflict?: string, said?: string | false) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    const r = await jsonRequest(url, method, body, said);
    inFlight.current = false;
    setPending(false);
    if (r.ok) { setError(null); after?.(); router.refresh(); }
    else setError((r.status === 409 && (conflict ?? r.body?.error)) || (method === "DELETE" ? "That didn't delete. Try again." : "That didn't save. Check the form and try again."));
  }
  return { act, error, pending };
}
