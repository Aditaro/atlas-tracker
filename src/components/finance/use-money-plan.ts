"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, readAmount, toDecimalString } from "@/lib/money";
import type { RegularItem } from "@/lib/queries/regular-money";

export type PlanKind = "salary" | "sip" | "subscription" | "bill";

function useAmount(start: string, currency: string) {
  const [text, setText] = useState(start), [bad, setBad] = useState(false);
  const read = () => { const minor = readAmount(text, currency); setBad(minor === null); return minor; };
  return { text, setText, read, bad: bad ? "Enter an amount" : null };
}

/** Changing the amount of something already in the plan. */
export function useRegularAmount(item: RegularItem, currency: string) {
  const { act, error, pending } = useAct();
  const amount = useAmount(toDecimalString(item.amountMinor, decimalsForCurrency(currency)), currency);
  function save() {
    const amountMinor = amount.read();
    if (amountMinor) void act(`/api/finance/bills/${item.id}`, "PATCH", { amountMinor });
  }
  return { text: amount.text, setText: amount.setText, save, pending, error: amount.bad ?? error };
}

/** Adding something regular. Starts the bank account and the investment first if it needs them. */
export function useAddRegular({ kind, bankId, newBank, budgets, investments, currency }: { kind: PlanKind; bankId: string | null; newBank: string; budgets: { id: string; name: string }[]; investments: { id: string; name: string }[]; currency: string }) {
  const { act, error, pending } = useAct();
  const amount = useAmount("", currency);
  const [name, setName] = useState(""), [day, setDay] = useState("1"), [failed, setFailed] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Fixed until it saves, so a second try can't make a second one.
  const [ids, setIds] = useState(() => ({ bill: newId(), fund: newId() }));
  // Another name is another investment, so it gets its own id.
  function rename(next: string) {
    setName(next);
    setIds((v) => ({ ...v, fund: newId() }));
  }
  async function add() {
    const amountMinor = amount.read();
    if (!amountMinor) return;
    setFailed(null);
    setSubmitting(true);
    try {
      const called = name.trim() || (kind === "salary" ? "Salary" : "");
      let accountId = bankId, investmentId: string | null = null;
      if (!accountId) {
        const made = await jsonRequest("/api/finance/accounts", "POST", { id: newBank, name: "Bank", type: "checking", openingBalanceMinor: 0 }, false);
        if (!made.ok) return setFailed(made.body?.error ?? "That didn't save. Try again.");
        accountId = newBank;
      }
      if (kind === "sip") {
        investmentId = investments.find((i) => i.name.toLowerCase() === called.toLowerCase())?.id ?? null;
        if (!investmentId) {
          const made = await jsonRequest("/api/finance/investments", "POST", { id: ids.fund, name: called, kind: "sip" }, false);
          if (!made.ok) return setFailed(made.body?.error ?? "That didn't save. Try again.");
          investmentId = ids.fund;
        }
      }
      await act("/api/finance/bills", "POST", { id: ids.bill, kind, name: called, amountMinor, cadence: "monthly", dayOfMonth: Number(day), accountId, investmentId, categoryId: kind === "bill" || kind === "subscription" ? budgets.find((b) => b.name.toLowerCase() === called.toLowerCase())?.id ?? null : null }, () => { setName(""); amount.setText(""); setIds({ bill: newId(), fund: newId() }); });
    } finally {
      setSubmitting(false);
    }
  }
  return { name, rename, text: amount.text, setText: amount.setText, day, setDay, add, pending: pending || submitting, error: amount.bad ?? failed ?? error };
}

/** What you keep aside each month for the wish list. Blank clears it. */
export function useWishAmount(minor: number | null, currency: string) {
  const { act, error, pending } = useAct();
  const amount = useAmount(minor ? toDecimalString(minor, decimalsForCurrency(currency)) : "", currency);
  function save() {
    const monthlyMinor = amount.text.trim() ? amount.read() : null;
    if (monthlyMinor || !amount.text.trim()) void act("/api/finance/wishes/budget", "PUT", { monthlyMinor });
  }
  return { text: amount.text, setText: amount.setText, save, pending, error: amount.bad ?? error };
}
