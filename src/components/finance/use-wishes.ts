"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, parseMoneyOrNull, readAmount } from "@/lib/money";
import type { WishRow } from "@/lib/queries/wishes";

function readWish(form: HTMLFormElement, currency: string) {
  const f = new FormData(form), text = (k: string) => String(f.get(k) ?? "").trim();
  const priceMinor = readAmount(text("price"), currency);
  return priceMinor ? { name: text("name"), priceMinor, wantBy: text("wantBy") || null, categoryId: text("categoryId") || null, note: text("note") || null } : null;
}

type Submit = React.FormEvent<HTMLFormElement>;

/** `id` stays the same until it saves, then changes, which also empties the form. */
export function useAddWish(currency: string) {
  const { act, error, pending } = useAct();
  const [bad, setBad] = useState(false);
  const [id, setId] = useState(newId);
  function onSubmit(e: Submit) {
    e.preventDefault();
    const wish = readWish(e.currentTarget, currency);
    setBad(!wish);
    if (wish) void act("/api/finance/wishes", "POST", { id, ...wish }, () => setId(newId()));
  }
  return { id, onSubmit, pending, error: bad ? "Enter a price" : error };
}

/** The three forms on one wish: put money aside, record buying it, and change it. */
export function useWishCard(wish: WishRow, currency: string) {
  const save = useAct(), edit = useAct(), buy = useAct();
  const [aside, setAside] = useState("");
  const [bad, setBad] = useState<"aside" | "edit" | "buy" | null>(null);
  const [purchase] = useState(newId);
  const url = `/api/finance/wishes/${wish.id}`;

  function putAside(e: Submit) {
    e.preventDefault();
    const minor = readAmount(aside, currency);
    setBad(minor ? null : "aside");
    if (minor) void save.act(url, "PATCH", { savedMinor: wish.savedMinor + minor, wasMinor: wish.savedMinor }, () => setAside(""));
  }
  function recordPurchase(e: Submit) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), minor = readAmount(String(f.get("paid")), currency);
    setBad(minor ? null : "buy");
    if (minor) void buy.act(`${url}/buy`, "POST", { id: purchase, accountId: f.get("account"), amountMinor: minor });
  }
  function saveChanges(e: Submit) {
    e.preventDefault();
    const changes = readWish(e.currentTarget, currency), kept = String(new FormData(e.currentTarget).get("kept") ?? "").trim();
    const savedMinor = kept ? parseMoneyOrNull(kept, { decimals: decimalsForCurrency(currency) }) : 0;
    const ok = changes && savedMinor !== null && savedMinor >= 0;
    setBad(ok ? null : "edit");
    if (ok) void edit.act(url, "PATCH", { ...changes, savedMinor, wasMinor: wish.savedMinor });
  }

  return {
    url,
    aside: { text: aside, setText: setAside, onSubmit: putAside, pending: save.pending, error: bad === "aside" ? "Enter an amount" : save.error },
    buy: { onSubmit: recordPurchase, pending: buy.pending, error: bad === "buy" ? "Enter an amount" : buy.error },
    edit: { onSubmit: saveChanges, pending: edit.pending, error: bad === "edit" ? "Check the amounts" : edit.error },
  };
}
