"use client";

import { useWishAmount } from "@/components/finance/use-money-plan";
import { useAddWish, useWishCard } from "@/components/finance/use-wishes";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { CardHeader } from "@/components/ui/card";
import { FormError, INPUT_CLASS as INPUT } from "@/components/ui/form";
import { Meter } from "@/components/ui/rows";
import { monthLabel, shortDate } from "@/lib/dates";
import { decimalsForCurrency, formatMoney, toDecimalString } from "@/lib/money";
import type { WishRow } from "@/lib/queries/wishes";

type Opt = { id: string; name: string };
const LABEL = "block text-sm text-text-secondary";

export function WishBudget({ monthlyMinor, usualMinor, currency }: { monthlyMinor: number | null; usualMinor: number; currency: string }) {
  const { text, setText, save, pending, error } = useWishAmount(monthlyMinor, currency);
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className={LABEL}>Put aside each month
        <span className="flex gap-2">
          <input className={INPUT} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="0" />
          <Button type="submit" className="mt-1 h-11" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </span>
      </label>
      {usualMinor > 0 ? <p className="mt-2 text-xs text-text-muted">You usually have about {formatMoney(usualMinor, { currency })} left over a month.</p> : null}
      <FormError error={error} />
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

export function AddWish({ categories, currency }: { categories: Opt[]; currency: string }) {
  const { id, onSubmit, pending, error } = useAddWish(currency);
  return (
    <form key={id} className="space-y-3" onSubmit={onSubmit}>
      <WishFields categories={categories} currency={currency} />
      <FormError error={error} />
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add to the list"}</Button>
    </form>
  );
}

export function WishCard({ wish, isFirst, accounts, categories, currency, today }: { wish: WishRow; isFirst: boolean; accounts: Opt[]; categories: Opt[]; currency: string; today: string }) {
  const { url, aside, buy, edit } = useWishCard(wish, currency);
  const money = (n: number) => formatMoney(n, { currency });
  const month = (d: string) => monthLabel(d, { relativeTo: today });
  const link = /^https?:\/\/\S+$/i.test(wish.note ?? "") ? wish.note! : null;
  return (
    <section aria-label={wish.name}>
      <CardHeader title={wish.name} action={<span data-numeric className="shrink-0 text-[0.9375rem] font-semibold">{money(wish.priceMinor)}</span>} />
      <p className={`text-[0.9375rem] ${wish.buyBy === "now" ? "font-medium text-good" : "text-text-secondary"}`}>
        {wish.buyBy === "now" ? "You have enough for this. Go get it." : wish.buyBy ? <>You can buy it by the end of <strong className="text-text">{month(wish.buyBy)}</strong></> : "Set a monthly amount above to see when you can buy it."}
      </p>
      {wish.neededMinor ? (
        <p className="mt-1 text-sm text-warn">
          {wish.neededMinor !== "now" ? `To have it by ${shortDate(wish.wantBy!, { relativeTo: today })}, put aside ${money(wish.neededMinor)} a month.`
            : wish.wantBy! < today ? "The day you wanted it by has passed."
              : `To have it by ${shortDate(wish.wantBy!, { relativeTo: today })}, put aside ${money(wish.leftMinor)} now.`}
        </p>
      ) : null}
      <div className="mt-3"><Meter filled={Math.round((wish.savedMinor / wish.priceMinor) * 100)} of={100} label={`Saved for ${wish.name}`} className="bg-money" /></div>
      <p className="mt-1.5 text-[0.8125rem] text-text-muted">{money(wish.savedMinor)} kept{wish.leftMinor ? `, ${money(wish.leftMinor)} to go` : ""}</p>
      {link ? <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm text-accent underline">Open the link</a> : wish.note ? <p className="mt-2 text-sm text-text-secondary">{wish.note}</p> : null}

      {wish.leftMinor ? (
        <form className="mt-2" onSubmit={aside.onSubmit}>
          <span className="flex gap-2">
            <input className={INPUT} inputMode="decimal" aria-label={`Amount to keep for ${wish.name}`} placeholder="Amount" value={aside.text} onChange={(e) => aside.setText(e.target.value)} required />
            <Button type="submit" className="mt-1 h-11 shrink-0" disabled={aside.pending}>{aside.pending ? "Saving…" : "Put aside"}</Button>
          </span>
          <FormError error={aside.error} />
        </form>
      ) : null}

      <div className="mt-2">
        {accounts.length ? (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Bought it</summary>
            <form className="space-y-3 pb-3" onSubmit={buy.onSubmit}>
              <div className="grid grid-cols-2 gap-3">
                <label className={LABEL}>What you paid<input name="paid" className={INPUT} inputMode="decimal" defaultValue={toDecimalString(wish.priceMinor, decimalsForCurrency(currency))} required /></label>
                <label className={LABEL}>From<select name="account" className={INPUT}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              </div>
              <FormError error={buy.error} />
              <Button type="submit" disabled={buy.pending}>{buy.pending ? "Saving…" : "Record it"}</Button>
            </form>
          </details>
        ) : null}
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Change it</summary>
          <form className="space-y-3 pb-3" onSubmit={edit.onSubmit}>
            <WishFields wish={wish} categories={categories} currency={currency} />
            <label className={LABEL}>Kept so far<input key={wish.savedMinor} name="kept" className={INPUT} inputMode="decimal" defaultValue={toDecimalString(wish.savedMinor, decimalsForCurrency(currency))} /></label>
            <FormError error={edit.error} />
            <span className="flex items-center justify-between gap-2"><Button type="submit" disabled={edit.pending}>{edit.pending ? "Saving…" : "Save changes"}</Button><ActButton icon="delete" url={url} method="DELETE" ask={`Delete “${wish.name}”? Any purchase already recorded stays in Money.`} preview={wish.note} aria-label={`Delete ${wish.name}`}>Delete</ActButton></span>
          </form>
        </details>
      </div>
      {isFirst ? null : <div className="-ml-3"><ActButton url={url} method="PATCH" body={{ first: true }} aria-label={`Save for ${wish.name} first`}>Save for this first</ActButton></div>}
    </section>
  );
}
