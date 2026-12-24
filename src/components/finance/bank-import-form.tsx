"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";
import { parseBankCSV, type BankParse } from "@/lib/finance/import-bank";

type Account = { id: string; name: string; currency: string };
const INPUT = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

/** Read the statement here, show exactly what will land, then import on confirm. */
export function BankImportForm({ accounts }: { accounts: Account[] }) {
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
    const res = await fetch("/api/finance/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accountId, filename: file.name, rows: file.parse.rows }),
    }).catch(() => null);
    setPending(false);
    if (!res?.ok) return setError("Import failed; nothing was saved. Try again.");
    setResult(await res.json());
    setFile(null);
    router.refresh();
  }

  const rows = file?.parse.rows ?? [];
  const out = rows.filter((r) => r.amountMinor < 0).reduce((s, r) => s + r.amountMinor, 0);
  const inn = rows.filter((r) => r.amountMinor > 0).reduce((s, r) => s + r.amountMinor, 0);
  const dates = rows.map((r) => r.date).sort();

  return (
    <Card className="mt-4 space-y-4">
      {accounts.length === 0 ? <p className="text-sm text-text-muted">Create an account first.</p> : (
        <>
          <label className="block text-sm">Account
            <select className={INPUT} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="block text-sm">Statement (.csv)
            <input type="file" accept=".csv,text/csv" className={INPUT + " py-2"} onChange={onFile} />
          </label>
        </>
      )}
      {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
      {result ? <p role="status" className="text-sm">Imported {result.imported} transactions; {result.duplicates} were already there. {result.categorised} were categorised from payee history.</p> : null}
      {file?.parse.unrecognised ? (
        <p className="text-sm text-critical">Couldn&apos;t find a Date column and an amount (or debit/credit) column in {file.name}.</p>
      ) : file ? (
        <div className="space-y-2 text-sm">
          <p><strong>{rows.length}</strong> rows from {file.name}, {dates[0]} to {dates[dates.length - 1]}.</p>
          <p className="text-text-secondary">Out {formatMoney(out, { currency })} · In {formatMoney(inn, { currency })}</p>
          {file.parse.skipped.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-critical">{file.parse.skipped.length} lines can&apos;t be read and will be skipped</summary>
              <ul className="mt-1 max-h-40 overflow-auto text-xs text-text-muted">
                {file.parse.skipped.slice(0, 100).map((s) => <li key={s.line}>Line {s.line}: {s.reason}</li>)}
              </ul>
            </details>
          ) : null}
          <Button type="button" variant="primary" disabled={pending || rows.length === 0} onClick={submit}>
            {pending ? "Importing…" : `Import ${rows.length} rows`}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
