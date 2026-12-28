"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { decimalsForCurrency, parseMoneyOrNull, toDecimalString } from "@/lib/money";
import type { RegularItem } from "@/lib/queries/regular-money";

/** Marking a regular payment as done for the amount it really was, and taking that back. */
export function useRegularRow(item: RegularItem, currency: string) {
  const { act, error, pending } = useAct();
  const [editing, setEditing] = useState(false);
  const decimals = decimalsForCurrency(currency);
  // Only what you typed is kept, so a new amount from the plan shows here straight away.
  const [typed, setAmount] = useState<string | null>(null);
  const amount = typed ?? toDecimalString(item.amountMinor, decimals);
  const [bad, setBad] = useState(false);
  const url = `/api/finance/bills/${item.id}/pay`;

  const typedMinor = parseMoneyOrNull(amount, { decimals });
  const shownMinor = !editing && typedMinor !== null && typedMinor !== item.amountMinor ? typedMinor : item.amountMinor;

  function mark() {
    const minor = typedMinor;
    if (!minor || minor <= 0) return setBad(true);
    setBad(false);
    void act(url, "POST", { dueOn: item.dueOn, amountMinor: minor }, () => { setEditing(false); setAmount(null); navigator.vibrate?.(12); }, "That one is already done.");
  }
  const undo = () => void act(url, "DELETE", { dueOn: item.doneOn }, undefined, undefined, "Undone");

  return { editing, setEditing, amount, setAmount, shownMinor, mark, undo, pending, error: bad ? "Enter an amount" : error };
}
