"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, parseMoney } from "@/lib/money";
import type { AccountRow, CategoryRow } from "@/lib/queries/finance";
import { parseTags } from "@/lib/voice-shared";

export type TransactionFormValues = {
  id?: string;
  kind: "expense" | "income" | "transfer";
  date: string;
  /** What the user typed, not a number — see NumberField in FoodForm. */
  amount: string;
  accountId: string;
  toAccountId?: string;
  payee: string;
  categoryId: string | null;
  note: string;
  /** As typed: "food, office". */
  tags: string;
};

/**
 * What the transaction form holds, and saving it.
 *
 * The id is generated here and sent with the request, so a retry or a queued
 * write replayed later lands on the same row rather than recording the same
 * expense twice. Same contract as HabitForm and FoodForm.
 */
export function useTransactionForm({
  accounts,
  categories,
  today,
  currency,
  initial,
}: {
  accounts: AccountRow[];
  categories: CategoryRow[];
  today: string;
  currency: string;
  initial?: Partial<TransactionFormValues>;
}) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const decimals = decimalsForCurrency(currency);

  const [values, setValues] = useState<TransactionFormValues>({
    kind: initial?.kind ?? "expense",
    date: initial?.date ?? today,
    amount: initial?.amount ?? "",
    accountId: initial?.accountId ?? accounts[0]?.id ?? "",
    toAccountId: initial?.toAccountId ?? accounts[1]?.id ?? "",
    payee: initial?.payee ?? "",
    categoryId: initial?.categoryId ?? null,
    note: initial?.note ?? "",
    tags: initial?.tags ?? "",
  });
  const [id] = useState(() => initial?.id ?? newId());
  /*
   * A transfer is two rows, so a replay needs BOTH ids to be stable. Minting
   * the second one server-side made a retried transfer insert a fresh second
   * leg under a new group, and told the user the write had failed on a write
   * that had succeeded.
   */
  const [toId] = useState(() => newId());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof TransactionFormValues>(
    key: K,
    value: TransactionFormValues[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  // "Groceries" has no business surviving a switch to Received — the chip
  // stops being shown, but the id would still be in the body.
  const pickKind = (kind: TransactionFormValues["kind"]) =>
    setValues((current) =>
      current.kind === kind ? current : { ...current, kind, categoryId: null },
    );

  const parsed = useMemo(
    () => parseMoney(values.amount, { decimals }),
    [values.amount, decimals],
  );
  const amountMinor = parsed.ok ? parsed.minor : null;

  // Categories are per direction: "Salary" has no business appearing when you
  // are recording what you spent.
  const relevantCategories = useMemo(
    () =>
      categories.filter(
        (c) => !c.archived && c.kind === (values.kind === "income" ? "income" : "expense"),
      ),
    [categories, values.kind],
  );

  const isTransfer = values.kind === "transfer";
  const sameAccount = isTransfer && values.accountId === values.toAccountId;

  const chosenTags = parseTags(values.tags);
  const toggleTag = (tag: string) =>
    set("tags", (chosenTags.includes(tag) ? chosenTags.filter((t) => t !== tag) : [...chosenTags, tag]).join(", "));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!amountMinor) {
      setError("Enter an amount");
      return;
    }
    if (sameAccount) {
      setError("Pick two different accounts");
      return;
    }

    setPending(true);
    setError(null);

    const body = editing
      ? isTransfer
        ? {
            date: values.date,
            amountMinor,
            // By role, not "the leg you happened to open" — a leg has no
            // inherent from-ness, and an edit that only knew about one of them
            // could put both on the same account.
            fromAccountId: values.accountId,
            toAccountId: values.toAccountId,
            note: values.note.trim() || null,
          }
        : {
            date: values.date,
            amountMinor,
            direction: values.kind,
            accountId: values.accountId,
            payee: values.payee.trim() || null,
            categoryId: values.categoryId,
            note: values.note.trim() || null,
            tags: values.tags,
          }
      : isTransfer
        ? {
            id,
            toId,
            kind: "transfer" as const,
            date: values.date,
            amountMinor,
            fromAccountId: values.accountId,
            toAccountId: values.toAccountId,
            note: values.note.trim() || null,
          }
        : {
            id,
            kind: values.kind,
            date: values.date,
            amountMinor,
            accountId: values.accountId,
            payee: values.payee.trim() || null,
            categoryId: values.categoryId,
            note: values.note.trim() || null,
            tags: values.tags,
          };

    const response = await jsonRequest(
      editing ? `/api/finance/transactions/${id}` : "/api/finance/transactions",
      editing ? "PATCH" : "POST",
      body,
    );

    if (response.ok) {
      router.push(`/finance?month=${values.date.slice(0, 7)}`);
      router.refresh();
      return;
    }

    setError(response.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { editing, values, set, pickKind, amountMinor, relevantCategories, isTransfer, sameAccount, chosenTags, toggleTag, error, pending, onSubmit };
}
