"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";

/** The first name and currency, saved with what the phone already knows. */
export function useWelcomeForm(known: { timezone: string; theme: string; weekStartsOn: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    const res = await jsonRequest("/api/settings", "PATCH", { name: name.trim(), timezone: known.timezone, currency, theme: known.theme, weekStartsOn: known.weekStartsOn }, false);
    if (!res.ok) { setBusy(false); return setError("That didn't save. Try again."); }
    router.replace("/guide"); router.refresh();
  }

  return { name, setName, currency, setCurrency, busy, error, submit };
}
