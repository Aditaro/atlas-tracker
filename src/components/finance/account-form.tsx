"use client";

import { useRouter } from "next/navigation";
import { useAccountForm, type AccountFormValues } from "@/components/finance/use-account-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
} from "@/lib/finance/shared";
import { formatMoney } from "@/lib/money";
import { FormError } from "@/components/ui/form";

/**
 * Add or edit an account.
 *
 * The opening balance is the position on the day you start tracking, and it is
 * the field people skip. Skipping it makes every balance in the app wrong by a
 * constant, which is why the label asks a question you can answer by looking at
 * your banking app rather than naming an accounting concept.
 */

export type { AccountFormValues };

export function AccountForm({
  currency,
  initial,
}: {
  currency: string;
  initial?: AccountFormValues;
}) {
  const router = useRouter();
  const { editing, values, setValues, isLiability, openingMinor, error, pending, onSubmit } = useAccountForm({ currency, initial });

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <Card className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">Name</span>
          <input
            autoFocus
            required
            value={values.name}
            onChange={(event) =>
              setValues((c) => ({ ...c, name: event.target.value }))
            }
            placeholder="HDFC Savings"
            className={INPUT}
          />
        </label>

        <fieldset>
          <legend className="mb-1.5 text-sm text-text-secondary">Kind</legend>
          <div className="flex flex-wrap gap-1.5">
            {ACCOUNT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={values.type === type}
                onClick={() => setValues((c) => ({ ...c, type }))}
                className={
                  values.type === type
                    ? "h-9 rounded-lg border border-border-strong bg-surface-3 px-3 text-sm font-medium"
                    : "h-9 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text-secondary hover:text-text"
                }
              >
                {ACCOUNT_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            {editing ? "Balance before your first recorded transaction" : isLiability ? "What you owe on it today" : "What's in it today"}
          </span>
          <input
            inputMode="decimal"
            value={values.opening}
            onChange={(event) =>
              setValues((c) => ({ ...c, opening: event.target.value }))
            }
            placeholder="0"
            data-numeric
            className={INPUT}
          />
          <span data-numeric className="mt-1 block text-xs text-text-muted">
            {openingMinor === null
              ? "That isn't an amount"
              : `Opens at ${formatMoney(openingMinor, { currency })}`}
          </span>
        </label>
        {isLiability ? null : (
          <label className="block">
            <span className="mb-1 block text-sm text-text-secondary">Minimum to keep in it <span className="text-text-muted">optional</span></span>
            <input inputMode="decimal" value={values.minimum ?? ""} onChange={(event) => setValues((c) => ({ ...c, minimum: event.target.value }))} placeholder="5000" data-numeric className={INPUT} />
            <span className="mt-1 block text-xs text-text-muted">Atlas asks each month whether you kept it, and shows the lowest it got to.</span>
          </label>
        )}
      </Card>

      <FormError error={error} />

      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={pending}
        >
          {pending ? "Saving…" : editing ? "Save changes" : "Add account"}
        </Button>
        <Button type="button" size="lg" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const INPUT =
  "h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm placeholder:text-text-muted focus:border-border-strong focus:outline-none";
