"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { parseBankCSV } from "@/lib/finance/import-bank";
import { decimalsForCurrency } from "@/lib/money";

export type ImportAccount = { id: string; name: string; currency: string };

/** The picked statement, read on this device, and sending it once you confirm. */
export function useBankImport(accounts: ImportAccount[]) {
  const router = useRouter();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [picked, setFile] = useState<{ name: string; text: string } | null>(null);
  const [result, setResult] = useState<{ imported: number; duplicates: number; categorised: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const currency = accounts.find((a) => a.id === accountId)?.currency ?? "INR", decimals = decimalsForCurrency(currency);
  const file = useMemo(() => picked && { name: picked.name, parse: parseBankCSV(picked.text, decimals) }, [picked, decimals]);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const picked = input.files?.[0];
    input.value = "";
    if (!picked) return;
    setResult(null);
    setError(null);
    setFile(null);
    try {
      // The phone lets you pick any file. A film would run the page out of memory.
      if (picked.size > 24_000_000) return setError(`${picked.name} is too big to be a statement.`);
      const text = await picked.text(), parse = parseBankCSV(text, decimals);
      if (parse.rows.length > 20_000) return setError(`${picked.name} has more than 20,000 entries. Export a shorter time at once.`);
      setFile({ name: picked.name, text });
    } catch {
      setError(`Couldn't read ${picked.name}. Is it a CSV?`);
    }
  }

  async function submit() {
    if (!file) return;
    setPending(true);
    setError(null);
    const res = await jsonRequest("/api/finance/import", "POST", { accountId, filename: file.name, rows: file.parse.rows }, false); // the page says how many came in
    setPending(false);
    if (!res.ok) return setError(res.body?.error ?? "That didn't import. Try again. Nothing comes in twice.");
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
