"use client";

import Link from "next/link";
import { RestoreBackup } from "@/components/settings/restore-backup";
import { useWelcomeForm } from "@/components/settings/use-welcome-form";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "JPY", "AUD", "CAD"];

export function WelcomeForm({ timezone, theme, weekStartsOn }: { timezone: string; theme: string; weekStartsOn: number }) {
  const { name, setName, currency, setCurrency, busy, error, submit } = useWelcomeForm({ timezone, theme, weekStartsOn });
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon */}
      <img src="/icon-192.png" alt="" className="size-20" />
      <h1 className="mt-6 font-display text-3xl font-bold">Welcome to Atlas</h1>
      <p className="mt-2 text-text-secondary">One place for your habits, money, training and thoughts. It stays on this phone, with no account and no tracking. Anyone who can unlock the phone can open it, so keep a screen lock.</p>
      <form className="mt-8 space-y-4" onSubmit={submit}>
        <label className="block text-sm text-text-secondary">What should Atlas call you?<input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="given-name" className={INPUT_CLASS} /></label>
        <label className="block text-sm text-text-secondary">Currency<select value={currency} onChange={(e) => setCurrency(e.target.value)} className={INPUT_CLASS}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <FormError error={error} />
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !name.trim()}>{busy ? "Setting up…" : "Start"}</Button>
        <p className="text-xs text-text-muted">By starting you agree to the <Link href="/terms" className="underline">terms of use</Link>. The <Link href="/privacy" className="underline">privacy page</Link> says what is kept and the risks. Atlas is for your own records, not medical or financial advice.</p>
      </form>
      <div className="mt-8"><p className="mb-2 text-sm text-text-muted">Used Atlas before?</p><RestoreBackup replacing={false} /></div>
    </main>
  );
}
