"use client";

import { Button } from "@/components/ui/button";
import { useLoginForm } from "./use-login-form";
import { FormError } from "@/components/ui/form";

export function LoginForm() {
  const { needsTwoFactor, pending, error, submit } = useLoginForm();

  return (
    <form onSubmit={submit} className="space-y-3">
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

      <FormError error={error} />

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
