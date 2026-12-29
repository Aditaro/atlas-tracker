"use client";

import { useBankImport, type ImportAccount } from "@/components/finance/use-bank-import";
import Link from "next/link";
import { FileUp, Landmark } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { formatMoney } from "@/lib/money";
import { shortDate } from "@/lib/dates";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";

/** Read the statement here, show exactly what will land, then import on confirm. */
export function BankImportForm({ accounts }: { accounts: ImportAccount[] }) {
  const { accountId, setAccountId, currency, file, rows, out, inn, dates, result, error, pending, onFile, submit } = useBankImport(accounts);

  if (accounts.length === 0) return <EmptyState icon={Landmark} family="money" message="Add the account this statement is for first." action={<Link href="/finance/accounts/new" className={buttonVariants({ variant: "primary" })}>Add an account</Link>} />;
  return (
    <Card className="mt-4 space-y-4">
      <label className="block text-sm text-text-secondary">Account
        <select className={INPUT} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      <label className="block text-sm text-text-secondary">Statement (.csv)
        <span className="press relative mt-1 flex min-h-24 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border-strong px-3 text-center text-[0.9375rem] text-text has-focus-visible:outline-2 has-focus-visible:outline-accent">
          <FileUp aria-hidden className="size-6 text-money" /><span className="max-w-full truncate">{file ? file.name : "Pick the file"}</span>
          <input type="file" accept=".csv,text/csv" className="absolute inset-0 size-full cursor-pointer opacity-0" onChange={onFile} />
        </span>
      </label>
      <FormError error={error} />
      {result ? <p role="status" className="text-sm">Imported {result.imported} transactions; {result.duplicates} were already there. {result.categorised} were categorised from payee history.</p> : null}
      {file?.parse.unrecognised ? (
        <p className="text-sm text-critical">Couldn&apos;t find a Date column and an amount (or debit/credit) column in {file.name}. Pick the .csv file from your bank.</p>
      ) : file ? (
        <div className="space-y-2 text-sm">
          <p className="text-[0.9375rem]"><strong>{rows.length}</strong> rows{dates.length ? `, ${shortDate(dates[0], { relativeTo: dates[dates.length - 1] })} to ${shortDate(dates[dates.length - 1])}` : ""}.</p>
          <p className="text-text-secondary">{formatMoney(out, { currency })} out and {formatMoney(inn, { currency })} in.</p>
          {file.parse.skipped.length > 0 ? (
            <details>
              <summary className="min-h-11 cursor-pointer py-3 text-critical">{file.parse.skipped.length} lines can&apos;t be read and will be skipped</summary>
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
