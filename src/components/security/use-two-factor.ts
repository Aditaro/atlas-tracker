"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { quietRequest } from "@/lib/api-client";

/** Turning the authenticator code on and off. */
export function useTwoFactor() {
  const router = useRouter();
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableMode, setDisableMode] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function startSetup() {
    setPending(true); setMessage(null);
    const response = await quietRequest("/api/auth/2fa/setup", "POST");
    if (response.ok) setSecret(response.body.secret);
    else setMessage(response.body?.error ?? "Could not start two-factor setup.");
    setPending(false);
  }

  async function verifySetup(event: React.FormEvent) {
    event.preventDefault(); setPending(true); setMessage(null);
    const response = await quietRequest("/api/auth/2fa/verify", "POST", { code });
    if (response.ok) { setRecoveryCodes(response.body.recoveryCodes); setSecret(null); setCode(""); router.refresh(); }
    else setMessage(response.body?.error ?? "Could not verify that code.");
    setPending(false);
  }

  async function disable(event: React.FormEvent) {
    event.preventDefault(); setPending(true); setMessage(null);
    const response = await quietRequest("/api/auth/2fa/disable", "POST", { code });
    if (response.ok) { setDisableMode(false); setCode(""); router.refresh(); }
    else setMessage(response.body?.error ?? "Could not disable two-factor authentication.");
    setPending(false);
  }

  return {
    secret, code, setCode, recoveryCodes, disableMode, pending, message, startSetup, verifySetup, disable,
    codesSaved: () => setRecoveryCodes(null),
    askToDisable: () => { setDisableMode(true); setMessage(null); },
    keepEnabled: () => { setDisableMode(false); setCode(""); },
  };
}
