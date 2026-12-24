"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { quietRequest } from "@/lib/api-client";
import { safeLoginRedirect } from "@/lib/login-redirect";

/** Signing in: email and password first, then a code if two-factor is on. */
export function useLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const { ok, body } = await quietRequest(needsTwoFactor ? "/api/auth/verify-2fa" : "/api/auth/login", "POST", needsTwoFactor ? { code: form.get("code") } : {
      email: form.get("email"), password: form.get("password"),
    });

    if (ok && body?.requiresTwoFactor) {
      setNeedsTwoFactor(true);
      setPending(false);
      return;
    }

    if (ok) {
      // A full refresh so the proxy re-runs and server components see the cookie.
      router.replace(safeLoginRedirect(params.get("next")));
      router.refresh();
      return;
    }

    setError(body?.error ?? "Something went wrong. Try again.");
    setPending(false);
  }

  return { needsTwoFactor, pending, error, submit };
}
