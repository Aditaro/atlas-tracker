"use client";

import { useBankImport, type ImportAccount } from "@/components/finance/use-bank-import";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";
import { FormError } from "@/components/ui/form";

const INPUT = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

/** Read the statement here, show exactly what will land, then import on confirm. */
export function BankImportForm({ accounts }: { accounts: ImportAccount[] }) {
  const { accountId, setAccountId, currency, file, rows, out, inn, dates, result, error, pending, onFile, submit } = useBankImport(accounts);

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
      <FormError error={error} />
      {result ? <p role="status" className="text-sm">Imported {result.imported} transactions; {result.duplicates} were already there. {result.categorised} were categorised from payee history.</p> : null}
      {file?.parse.unrecognised ? (
        <p className="text-sm text-critical">Couldn&apos;t find a Date column and an amount (or debit/credit) column in {file.name}. Pick the .csv file from your bank.</p>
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
