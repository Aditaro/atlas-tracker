"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTransactionForm, type TransactionFormValues } from "@/components/finance/use-transaction-form";
import type { AccountRow, CategoryRow } from "@/lib/queries/finance";
import { formatMoney } from "@/lib/money";
import { FormError } from "@/components/ui/form";

/**
 * One form for recording and correcting money moving.
 *
 * The amount is the hero, because that is the field you came to fill in. It
 * accepts what a person actually types — "1,234.56", "₹1234", "1234." — and is
 * parsed by `money.ts` on the digit string, never through a float.
 */

export type { TransactionFormValues };

const KIND_TABS = [
  { key: "expense", label: "Spent" },
  { key: "income", label: "Received" },
  { key: "transfer", label: "Moved" },
] as const;

export function TransactionForm({
  accounts,
  categories,
  today,
  currency,
  initial,
  tagIdeas = [],
  /** A transfer leg can change its own account, but not become an expense. */
  lockedKind,
}: {
  accounts: AccountRow[];
  categories: CategoryRow[];
  today: string;
  currency: string;
  initial?: Partial<TransactionFormValues>;
  /** Tags you already use, offered as one tap. */
  tagIdeas?: string[];
  lockedKind?: boolean;
}) {
  const router = useRouter();
  const { editing, values, set, pickKind, amountMinor, relevantCategories, isTransfer, sameAccount, chosenTags, toggleTag, error, pending, onSubmit } =
    useTransactionForm({ accounts, categories, today, currency, initial });

  /*
   * A wall of thirty chips is a wall you scroll past, so only the ones you
   * actually use are shown — the server hands them over in use order. The rest
   * are one tap away rather than gone: a category you created and cannot find
   * is worse than one you have to reach for.
   */
  const [showAllCategories, setShowAllCategories] = useState(false);
  const VISIBLE_CATEGORIES = 9;
  const selectedIsHidden =
    values.categoryId !== null &&
    relevantCategories.findIndex((c) => c.id === values.categoryId) >=
      VISIBLE_CATEGORIES;
  const showAll = showAllCategories || selectedIsHidden;
  const shownCategories = showAll
    ? relevantCategories
    : relevantCategories.slice(0, VISIBLE_CATEGORIES);
  const hiddenCount = relevantCategories.length - shownCategories.length;

  const canTransfer = accounts.length >= 2;

  if (accounts.length === 0) {
    return (
      <Card className="mt-4">
        <p className="text-sm text-text-secondary">
          Money needs somewhere to sit. Add an account first — its opening
          balance is what it holds today, so every figure after it is right.
        </p>
        <Button
          className="mt-3"
          variant="primary"
          onClick={() => router.push("/finance/accounts/new")}
        >
          Add an account
        </Button>
      </Card>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      {!lockedKind ? (
        <div
          role="tablist"
          aria-label="What happened"
          className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-2 p-1"
        >
          {KIND_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={values.kind === tab.key}
              disabled={tab.key === "transfer" && !canTransfer}
              onClick={() => pickKind(tab.key)}
              className={
                values.kind === tab.key
                  ? "h-9 rounded-md bg-surface text-sm font-medium text-text"
                  : "h-9 rounded-md text-sm text-text-secondary hover:text-text disabled:cursor-not-allowed disabled:opacity-45"
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
      ) : null}
      {!lockedKind && !canTransfer ? <p className="text-xs text-text-muted">Add a second account to record a transfer.</p> : null}

      <Card className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">Amount</span>
          <input
            autoFocus={!editing}
            required
            inputMode="decimal"
            value={values.amount}
            onChange={(event) => set("amount", event.target.value)}
            placeholder="0"
            aria-describedby="amount-echo"
            data-numeric
            className="h-16 w-full rounded-lg border border-border bg-surface-2 px-3 font-display text-3xl font-bold placeholder:text-text-muted focus:border-border-strong focus:outline-none"
          />
          {/*
            Echoing the parsed amount back is the cheapest guard against the
            slipped decimal point — the mistake that is invisible in the field
            and obvious the moment it is written out in full.
          */}
          <span
            id="amount-echo"
            data-numeric
            className="mt-1 block text-xs text-text-muted"
          >
            {values.amount.trim() === ""
              ? " "
              : amountMinor
                ? formatMoney(
                    values.kind === "income" ? amountMinor : -amountMinor,
                    { currency, signDisplay: isTransfer ? "never" : "auto" },
                  )
                : "That isn't an amount"}
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-text-secondary">
              {isTransfer ? "From" : "Account"}
            </span>
            <select
              value={values.accountId}
              onChange={(event) => set("accountId", event.target.value)}
              className={INPUT}
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>

          {isTransfer ? (
            <label className="block">
              <span className="mb-1 block text-sm text-text-secondary">To</span>
              <select
                value={values.toAccountId}
                onChange={(event) => set("toAccountId", event.target.value)}
                className={INPUT}
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block text-sm text-text-secondary">Date</span>
              <input
                type="date"
                required
                value={values.date}
                max={today}
                onChange={(event) => set("date", event.target.value)}
                data-numeric
                className={INPUT}
              />
            </label>
          )}
        </div>

        {isTransfer ? (
          <>
            {sameAccount ? (
              <p role="alert" className="text-sm text-critical">
                Money can&apos;t move to the account it came from.
              </p>
            ) : null}
            <label className="block">
              <span className="mb-1 block text-sm text-text-secondary">Date</span>
              <input
                type="date"
                required
                value={values.date}
                max={today}
                onChange={(event) => set("date", event.target.value)}
                data-numeric
                className={INPUT}
              />
            </label>
          </>
        ) : (
          <label className="block">
            <span className="mb-1 block text-sm text-text-secondary">
              {values.kind === "income" ? "From whom" : "Paid to"}
            </span>
            <input
              value={values.payee}
              onChange={(event) => set("payee", event.target.value)}
              placeholder={values.kind === "income" ? "Employer" : "Shop or person"}
              className={INPUT}
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-sm text-text-secondary">
            Note <span className="text-text-muted">optional</span>
          </span>
          <input
            value={values.note}
            onChange={(event) => set("note", event.target.value)}
            className={INPUT}
          />
        </label>

        {isTransfer ? null : (
          <div>
            <label className="block">
              <span className="mb-1 block text-sm text-text-secondary">
                Tags <span className="text-text-muted">optional, with commas between</span>
              </span>
              <input value={values.tags} onChange={(event) => set("tags", event.target.value)} maxLength={400} placeholder="food, office" autoCapitalize="none" className={INPUT} />
            </label>
            {tagIdeas.length ? (
              <div role="group" aria-label="Tags you use" className="mt-2 flex flex-wrap gap-1.5">
                {tagIdeas.map((tag) => (
                  <CategoryChip key={tag} selected={chosenTags.includes(tag)} label={tag} onClick={() => toggleTag(tag)} />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {!isTransfer && relevantCategories.length > 0 ? (
        <Card>
          <fieldset>
            <legend className="mb-2 text-sm text-text-secondary">Category</legend>
            <div className="flex flex-wrap gap-1.5">
              <CategoryChip
                selected={values.categoryId === null}
                onClick={() => set("categoryId", null)}
                label="None"
              />
              {shownCategories.map((category) => (
                <CategoryChip
                  key={category.id}
                  selected={values.categoryId === category.id}
                  onClick={() => set("categoryId", category.id)}
                  label={category.name}
                  color={category.color}
                />
              ))}
              {hiddenCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowAllCategories(true)}
                  className="inline-flex h-9 items-center rounded-lg border border-border bg-surface-2 px-3 text-sm text-text-secondary hover:text-text"
                >
                  {hiddenCount} more
                </button>
              ) : null}
            </div>
          </fieldset>
        </Card>
      ) : null}

      <FormError error={error} />

      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="flex-1"
          disabled={pending || sameAccount}
        >
          {pending ? "Saving…" : editing ? "Save changes" : "Record it"}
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

function CategoryChip({
  label,
  color,
  selected,
  onClick,
}: {
  label: string;
  color?: string | null;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        selected
          ? "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-3 px-3 text-sm font-medium"
          : "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text-secondary hover:text-text"
      }
    >
      {color ? (
        <span
          aria-hidden
          className="size-2 rounded-full"
          style={{ background: color }}
        />
      ) : null}
      {label}
    </button>
  );
}
