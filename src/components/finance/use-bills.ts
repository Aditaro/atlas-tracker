"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import type { RegularKind } from "@/lib/finance/bills";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, parseMoneyOrNull, readAmount } from "@/lib/money";

/** A new salary, SIP, subscription or bill. */
export function useAddBill(firstAccountId: string, currency: string) {
  const { act, error, pending } = useAct();
  const [kind, setKind] = useState<RegularKind>("salary");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<"monthly" | "yearly">("monthly");
  const [day, setDay] = useState(1);
  const [month, setMonth] = useState(1);
  const [accountId, setAccountId] = useState(firstAccountId);
  const [categoryId, setCategoryId] = useState("");
  const [investmentId, setInvestmentId] = useState("");
  const [bad, setBad] = useState(false);
  // The categories on offer change with the kind, so the old pick goes.
  function pickKind(next: RegularKind) {
    setKind(next);
    setCategoryId("");
  }
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const minor = readAmount(amount, currency);
    if (!minor) return setBad(true);
    setBad(false);
    void act("/api/finance/bills", "POST", { id: newId(), kind, name, amountMinor: minor, cadence, dayOfMonth: day, monthOfYear: cadence === "yearly" ? month : null, accountId, categoryId: categoryId || null, investmentId: kind === "sip" ? investmentId || null : null }, () => { setName(""); setAmount(""); });
  }
  return { kind, pickKind, name, setName, amount, setAmount, cadence, setCadence, day, setDay, month, setMonth, accountId, setAccountId, categoryId, setCategoryId, investmentId, setInvestmentId, onSubmit, pending, error: bad ? "Enter an amount" : error };
}

export type EntryKind = "valuation" | "in" | "out";

/** One amount against an investment. */
export function useAddEntry(investmentId: string, today: string, currency: string) {
  const { act, error, pending } = useAct();
  const [kind, setKind] = useState<EntryKind>("valuation");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [bad, setBad] = useState(false);
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const minor = parseMoneyOrNull(amount, { decimals: decimalsForCurrency(currency) });
    if (minor === null || minor < 0 || (kind !== "valuation" && minor === 0)) return setBad(true);
    setBad(false);
    void act(`/api/finance/investments/${investmentId}/entries`, "POST", { id: newId(), date, kind: kind === "valuation" ? "valuation" : "contribution", amountMinor: kind === "out" ? -minor : minor }, () => { setAmount(""); setKind("valuation"); setDate(today); });
  }
  return { kind, setKind, amount, setAmount, date, setDate, onSubmit, pending, error: bad ? "Enter an amount" : error };
}

export function useAddBudget(currency: string) {
  const { act, error, pending } = useAct();
  const [name, setName] = useState(""), [amount, setAmount] = useState(""), [bad, setBad] = useState(false);
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const minor = readAmount(amount, currency);
    if (!minor) return setBad(true);
    setBad(false);
    void act("/api/finance/budgets", "PUT", { name, amountMinor: minor }, () => { setName(""); setAmount(""); });
  }
  return { name, setName, amount, setAmount, onSubmit, pending, error: bad ? "Enter an amount" : error };
}
