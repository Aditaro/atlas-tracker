"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RestoreBackup } from "@/components/settings/restore-backup";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { jsonRequest } from "@/lib/api-client";

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "JPY", "AUD", "CAD"];

export function WelcomeForm({ timezone, theme, weekStartsOn }: { timezone: string; theme: string; weekStartsOn: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon */}
      <img src="/icon-192.png" alt="" className="size-20" />
      <h1 className="mt-6 font-display text-3xl font-bold">Welcome to Atlas</h1>
      <p className="mt-2 text-text-secondary">One place for your habits, money, training and thoughts. Everything stays on this phone: no account, and nobody else can see it.</p>
      <form className="mt-8 space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null);
        const res = await jsonRequest("/api/settings", "PATCH", { name: name.trim(), timezone, currency, theme, weekStartsOn });
        if (!res.ok) { setBusy(false); return setError("That didn't save. Try again."); }
        router.replace("/guide"); router.refresh();
      }}>
        <label className="block text-sm text-text-secondary">What should Atlas call you?<input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="given-name" className={INPUT_CLASS} /></label>
        <label className="block text-sm text-text-secondary">Currency<select value={currency} onChange={(e) => setCurrency(e.target.value)} className={INPUT_CLASS}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <FormError error={error} />
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || !name.trim()}>{busy ? "Setting up…" : "Start"}</Button>
      </form>
      <div className="mt-8"><p className="mb-2 text-sm text-text-muted">Used Atlas before?</p><RestoreBackup replacing={false} /></div>
    </main>
  );
}
