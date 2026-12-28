"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { decimalsForCurrency, readAmount } from "@/lib/money";

/** Setting and removing monthly budgets, with one error line for the whole list. */
export function useBudgetEditor(currency: string) {
  const router = useRouter();
  const decimals = decimalsForCurrency(currency);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function save(categoryId: string, text: string) {
    const amountMinor = readAmount(text, currency);
    if (!amountMinor) return setError("Enter an amount above zero.");
    setError(null);
    setPending(categoryId);
    const res = await jsonRequest("/api/finance/budgets", "PUT", { categoryId, amountMinor });
    setPending(null);
    if (!res.ok) return setError("Could not save that budget.");
    router.refresh();
  }

  return { decimals, error, pending, save };
}
