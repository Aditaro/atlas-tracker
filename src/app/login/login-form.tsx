"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { safeLoginRedirect } from "@/lib/login-redirect";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const response = await fetch(needsTwoFactor ? "/api/auth/verify-2fa" : "/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(needsTwoFactor ? { code: form.get("code") } : {
        email: form.get("email"), password: form.get("password"),
      }),
    });

    const body = await response.json().catch(() => null);
    if (response.ok && body?.requiresTwoFactor) {
      setNeedsTwoFactor(true);
      setPending(false);
      return;
    }

    if (response.ok) {
      // A full refresh so the proxy re-runs and server components see the cookie.
      router.replace(safeLoginRedirect(params.get("next")));
      router.refresh();
      return;
    }

    setError(body?.error ?? "Something went wrong. Try again.");
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {!needsTwoFactor ? <>
      <div>
        <label htmlFor="email" className="mb-1 block text-sm text-text-secondary">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-1 block text-sm text-text-secondary"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent"
        />
      </div>
      </> : <div>
        <label htmlFor="code" className="mb-1 block text-sm text-text-secondary">
          Authenticator or recovery code
        </label>
        <input
          id="code"
          name="code"
          autoComplete="one-time-code"
          autoFocus
          required
          className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-accent"
        />
        <p className="mt-1 text-xs text-text-muted">Enter the six-digit code from your authenticator, or one saved recovery code.</p>
      </div>}

      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        disabled={pending}
        className="w-full"
      >
        {pending ? "Checking…" : needsTwoFactor ? "Verify" : "Sign in"}
      </Button>
    </form>
  );
}
