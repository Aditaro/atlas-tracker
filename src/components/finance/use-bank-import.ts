"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { parseBankCSV, type BankParse } from "@/lib/finance/import-bank";

export type ImportAccount = { id: string; name: string; currency: string };

/** The picked statement, read on this device, and sending it once you confirm. */
export function useBankImport(accounts: ImportAccount[]) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [file, setFile] = useState<{ name: string; parse: BankParse } | null>(null);
  const [result, setResult] = useState<{ imported: number; duplicates: number; categorised: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const currency = accounts.find((a) => a.id === accountId)?.currency ?? "INR";

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const picked = input.files?.[0];
    input.value = "";
    setResult(null);
    setError(null);
    if (!picked) return;
    try {
      setFile({ name: picked.name, parse: parseBankCSV(await picked.text()) });
    } catch {
      setFile(null);
      setError("Could not read that file.");
    }
  }

  async function submit() {
    if (!file) return;
    setPending(true);
    setError(null);
    const res = await jsonRequest("/api/finance/import", "POST", { accountId, filename: file.name, rows: file.parse.rows });
    setPending(false);
    if (!res.ok) return setError("Import failed; nothing was saved. Try again.");
    setResult(res.body);
    setFile(null);
    router.refresh();
  }

  const rows = file?.parse.rows ?? [];
  const out = rows.filter((r) => r.amountMinor < 0).reduce((s, r) => s + r.amountMinor, 0);
  const inn = rows.filter((r) => r.amountMinor > 0).reduce((s, r) => s + r.amountMinor, 0);
  const dates = rows.map((r) => r.date).sort();

  return { accountId, setAccountId, currency, file, rows, out, inn, dates, result, error, pending, onFile, submit };
}
