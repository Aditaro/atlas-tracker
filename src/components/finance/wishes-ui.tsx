"use client";

import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS as INPUT, useAct } from "@/components/ui/form";
import { monthLabel, shortDate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull, toDecimalString } from "@/lib/money";
import type { WishRow } from "@/lib/queries/wishes";

type Opt = { id: string; name: string };
const LABEL = "block text-sm text-text-secondary";

/** An amount above zero, or null. */
function readAmount(text: string, currency: string) {
  const minor = parseMoneyOrNull(text, { decimals: decimalsForCurrency(currency) });
  return minor && minor > 0 ? minor : null;
}

export function WishBudget({ monthlyMinor, usualMinor, currency }: { monthlyMinor: number | null; usualMinor: number; currency: string }) {
  const { act, error, pending } = useAct();
  const [text, setText] = useState(monthlyMinor ? toDecimalString(monthlyMinor, decimalsForCurrency(currency)) : "");
  const [bad, setBad] = useState(false);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const minor = text.trim() ? readAmount(text, currency) : null;
      setBad(Boolean(text.trim()) && !minor);
      if (!text.trim() || minor) void act("/api/finance/wishes/budget", "PUT", { monthlyMinor: minor });
    }}>
      <label className={LABEL}>Put aside each month
        <span className="flex gap-2">
          <input className={INPUT} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" />
          <Button type="submit" className="mt-1 h-11" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </span>
      </label>
      {usualMinor > 0 ? <p className="mt-2 text-xs text-text-muted">You usually have about {formatMoney(usualMinor, { currency })} left over a month.</p> : null}
      <FormError error={bad ? "Enter an amount" : error} />
    </form>
  );
}

function WishFields({ wish, categories, currency }: { wish?: WishRow; categories: Opt[]; currency: string }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className={`col-span-2 ${LABEL}`}>What is it?<input name="name" className={INPUT} defaultValue={wish?.name} required maxLength={100} placeholder="Headphones" /></label>
      <label className={LABEL}>Price<input name="price" className={INPUT} inputMode="decimal" defaultValue={wish ? toDecimalString(wish.priceMinor, decimalsForCurrency(currency)) : ""} required placeholder="0" /></label>
      <label className={LABEL}>Want it by <span className="text-text-muted">optional</span><input name="wantBy" type="date" className={INPUT} defaultValue={wish?.wantBy ?? ""} /></label>
      <label className={`col-span-2 ${LABEL}`}>Category <span className="text-text-muted">optional</span><select name="categoryId" className={INPUT} defaultValue={wish?.categoryId ?? ""}><option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className={`col-span-2 ${LABEL}`}>Link or note <span className="text-text-muted">optional</span><input name="note" className={INPUT} defaultValue={wish?.note ?? ""} maxLength={500} /></label>
    </div>
  );
}

function readWish(form: HTMLFormElement, currency: string) {
  const f = new FormData(form), text = (k: string) => String(f.get(k) ?? "").trim();
  const priceMinor = readAmount(text("price"), currency);
  return priceMinor ? { name: text("name"), priceMinor, wantBy: text("wantBy") || null, categoryId: text("categoryId") || null, note: text("note") || null } : null;
}

export function AddWish({ categories, currency }: { categories: Opt[]; currency: string }) {
  const { act, error, pending } = useAct();
  const [bad, setBad] = useState(false);
  const [id, setId] = useState(newId);
  return (
    <form key={id} className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const wish = readWish(e.currentTarget, currency);
      setBad(!wish);
      if (wish) void act("/api/finance/wishes", "POST", { id, ...wish }, () => setId(newId()));
    }}>
      <WishFields categories={categories} currency={currency} />
      <FormError error={bad ? "Enter a price" : error} />
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add to the list"}</Button>
    </form>
  );
}

export function WishCard({ wish, isFirst, accounts, categories, currency, today }: { wish: WishRow; isFirst: boolean; accounts: Opt[]; categories: Opt[]; currency: string; today: string }) {
  const save = useAct(), edit = useAct(), buy = useAct();
  const [aside, setAside] = useState("");
  const [bad, setBad] = useState<"aside" | "edit" | "buy" | null>(null);
  const [purchase] = useState(newId);
  const url = `/api/finance/wishes/${wish.id}`;
  const money = (n: number) => formatMoney(n, { currency });
  const month = (d: string) => monthLabel(d, { relativeTo: today });
  const link = /^https?:\/\/\S+$/i.test(wish.note ?? "") ? wish.note! : null;
  return (
    <Card aria-label={wish.name}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 font-semibold">{wish.name}</h3>
        <span data-numeric className="shrink-0 text-sm">{money(wish.priceMinor)}</span>
      </div>
      <p className={`mt-1 text-sm ${wish.buyBy === "now" ? "font-medium text-good" : "text-text-secondary"}`}>
        {wish.buyBy === "now" ? "You have enough for this. Go get it." : wish.buyBy ? <>You can buy it by the end of <strong className="text-text">{month(wish.buyBy)}</strong></> : "Set a monthly amount above to see when you can buy it."}
      </p>
      {wish.neededMinor ? (
        <p className="mt-1 text-sm text-warn">
          {wish.neededMinor !== "now" ? `To have it by ${shortDate(wish.wantBy!, { relativeTo: today })}, put aside ${money(wish.neededMinor)} a month.`
            : wish.wantBy! < today ? "The day you wanted it by has passed."
              : `To have it by ${shortDate(wish.wantBy!, { relativeTo: today })}, put aside ${money(wish.leftMinor)} now.`}
        </p>
      ) : null}
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-label={`Saved for ${wish.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((wish.savedMinor / wish.priceMinor) * 100))}>
        <div className="grow-in h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (wish.savedMinor / wish.priceMinor) * 100)}%` }} />
      </div>
      <p className="mt-1 text-xs text-text-muted">{money(wish.savedMinor)} kept{wish.leftMinor ? `, ${money(wish.leftMinor)} to go` : ""}</p>
      {link ? <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent underline">Open the link</a> : wish.note ? <p className="mt-2 text-sm text-text-secondary">{wish.note}</p> : null}

      {wish.leftMinor ? (
        <form className="mt-2" onSubmit={(e) => {
          e.preventDefault();
          const minor = readAmount(aside, currency);
          setBad(minor ? null : "aside");
          if (minor) void save.act(url, "PATCH", { savedMinor: wish.savedMinor + minor, wasMinor: wish.savedMinor }, () => setAside(""));
        }}>
          <span className="flex gap-2">
            <input className={INPUT} inputMode="decimal" aria-label={`Amount to keep for ${wish.name}`} placeholder="Amount" value={aside} onChange={(e) => setAside(e.target.value)} required />
            <Button type="submit" className="mt-1 h-11 shrink-0" disabled={save.pending}>Put aside</Button>
          </span>
          <FormError error={bad === "aside" ? "Enter an amount" : save.error} />
        </form>
      ) : null}

      <div className="mt-3 border-t border-border">
        {accounts.length ? (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Bought it</summary>
            <form className="space-y-3 pb-3" onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget), minor = readAmount(String(f.get("paid")), currency);
              setBad(minor ? null : "buy");
              if (minor) void buy.act(`${url}/buy`, "POST", { id: purchase, accountId: f.get("account"), amountMinor: minor });
            }}>
              <div className="grid grid-cols-2 gap-3">
                <label className={LABEL}>What you paid<input name="paid" className={INPUT} inputMode="decimal" defaultValue={toDecimalString(wish.priceMinor, decimalsForCurrency(currency))} required /></label>
                <label className={LABEL}>From<select name="account" className={INPUT}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              </div>
              <FormError error={bad === "buy" ? "Enter an amount" : buy.error} />
              <Button type="submit" variant="primary" disabled={buy.pending}>{buy.pending ? "Saving…" : "Record it"}</Button>
            </form>
          </details>
        ) : null}
        <details className="border-t border-border">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Change it</summary>
          <form className="space-y-3 pb-3" onSubmit={(e) => {
            e.preventDefault();
            const changes = readWish(e.currentTarget, currency), kept = String(new FormData(e.currentTarget).get("kept") ?? "").trim();
            const savedMinor = kept ? parseMoneyOrNull(kept, { decimals: decimalsForCurrency(currency) }) : 0;
            const ok = changes && savedMinor !== null && savedMinor >= 0;
            setBad(ok ? null : "edit");
            if (ok) void edit.act(url, "PATCH", { ...changes, savedMinor, wasMinor: wish.savedMinor });
          }}>
            <WishFields wish={wish} categories={categories} currency={currency} />
            <label className={LABEL}>Kept so far<input key={wish.savedMinor} name="kept" className={INPUT} inputMode="decimal" defaultValue={toDecimalString(wish.savedMinor, decimalsForCurrency(currency))} /></label>
            <FormError error={bad === "edit" ? "Check the amounts" : edit.error} />
            <Button type="submit" disabled={edit.pending}>{edit.pending ? "Saving…" : "Save changes"}</Button>
          </form>
        </details>
      </div>
      <div className="flex flex-wrap gap-1 border-t border-border pt-2">
        {isFirst ? null : <ActButton url={url} method="PATCH" body={{ first: true }} aria-label={`Save for ${wish.name} first`}>Save for this first</ActButton>}
        <ActButton url={url} method="DELETE" ask="Take it off the list?" aria-label={`Delete ${wish.name}`}>Delete</ActButton>
      </div>
    </Card>
  );
}
