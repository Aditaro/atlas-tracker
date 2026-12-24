"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";

export function TwoFactorCard({ initial }: { initial: { enabled: boolean; recoveryCodesRemaining: number } }) {
  const router = useRouter();
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableMode, setDisableMode] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function startSetup() {
    setPending(true); setMessage(null);
    const response = await fetch("/api/auth/2fa/setup", { method: "POST" }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (response?.ok) setSecret(body.secret);
    else setMessage(body?.error ?? "Could not start two-factor setup.");
    setPending(false);
  }

  async function verifySetup(event: React.FormEvent) {
    event.preventDefault(); setPending(true); setMessage(null);
    const response = await fetch("/api/auth/2fa/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (response?.ok) { setRecoveryCodes(body.recoveryCodes); setSecret(null); setCode(""); router.refresh(); }
    else setMessage(body?.error ?? "Could not verify that code.");
    setPending(false);
  }

  async function disable(event: React.FormEvent) {
    event.preventDefault(); setPending(true); setMessage(null);
    const response = await fetch("/api/auth/2fa/disable", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    const body = await response?.json().catch(() => null);
    if (response?.ok) { setDisableMode(false); setCode(""); router.refresh(); }
    else setMessage(body?.error ?? "Could not disable two-factor authentication.");
    setPending(false);
  }

  return <Card className="space-y-4">
    <CardHeader title="Two-factor authentication" />
    {recoveryCodes ? <div className="rounded-lg border border-accent bg-accent/10 p-3"><p className="text-sm font-medium">Save these recovery codes now.</p><p className="mt-1 text-xs text-text-muted">They are shown once. Each works once if you lose your authenticator.</p><ul className="mt-3 grid grid-cols-2 gap-1 font-mono text-sm">{recoveryCodes.map((item) => <li key={item}>{item}</li>)}</ul><Button type="button" className="mt-3" size="sm" onClick={() => setRecoveryCodes(null)}>I saved them</Button></div> : null}
    {initial.enabled && !disableMode ? <><p className="text-sm text-text-secondary">Enabled. <span data-numeric>{initial.recoveryCodesRemaining}</span> recovery codes remain.</p><Button type="button" variant="surface" size="sm" onClick={() => { setDisableMode(true); setMessage(null); }}>Disable two-factor authentication</Button></> : null}
    {!initial.enabled && !secret ? <><p className="text-sm text-text-secondary">Require an authenticator code when signing in on a new laptop or phone.</p><Button type="button" variant="surface" size="sm" disabled={pending} onClick={startSetup}>{pending ? "Preparing…" : "Set up authenticator app"}</Button></> : null}
    {secret ? <form onSubmit={verifySetup} className="space-y-3"><p className="text-sm text-text-secondary">Add a TOTP account in your authenticator app, then enter this setup key:</p><output className="block break-all rounded-lg bg-surface-2 p-3 font-mono text-sm select-all">{secret}</output><label className="block text-sm text-text-secondary">Six-digit code<input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" required className={INPUT} /></label><Button type="submit" variant="primary" size="sm" disabled={pending}>{pending ? "Verifying…" : "Enable two-factor authentication"}</Button></form> : null}
    {disableMode ? <form onSubmit={disable} className="space-y-3"><p className="text-sm text-critical">Enter a current authenticator or recovery code to disable this protection.</p><label className="block text-sm text-text-secondary">Verification code<input value={code} onChange={(event) => setCode(event.target.value)} required className={INPUT} /></label><div className="flex gap-2"><Button type="submit" variant="danger" size="sm" disabled={pending}>{pending ? "Disabling…" : "Disable"}</Button><Button type="button" variant="surface" size="sm" onClick={() => { setDisableMode(false); setCode(""); }}>Cancel</Button></div></form> : null}
    {message ? <p role="alert" className="text-sm text-critical">{message}</p> : null}
  </Card>;
}

const INPUT = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";
