"use client";

import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

export function AddTreat() {
  const { act, error, pending } = useAct();
  const [name, setName] = useState(""), [cost, setCost] = useState(""), [id, setId] = useState(newId);
  return (
    <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void act("/api/rewards", "POST", { id, name, cost: Number(cost) }, () => { setName(""); setCost(""); setId(newId()); }); }}>
      <label className="min-w-0 flex-1 basis-40 text-xs text-text-secondary">Treat<input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="An episode" className={INPUT_CLASS} /></label>
      <label className="w-24 text-xs text-text-secondary">Coins<input required type="number" inputMode="numeric" min={1} max={100000} step={1} value={cost} onChange={(e) => setCost(e.target.value)} className={INPUT_CLASS} /></label>
      <Button type="submit" size="sm" className="h-11" disabled={pending}>{pending ? "Adding…" : "Add"}</Button>
      <FormError error={error} />
    </form>
  );
}

export function TreatRow({ treat, coins }: { treat: { id: string; name: string; cost: number }; coins: number }) {
  const { act, error, pending } = useAct();
  // One id until it succeeds, so tapping twice pays once.
  const [claimId, setClaimId] = useState(newId);
  const short = treat.cost - coins;
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-2 py-1">
      <span className="min-w-0 flex-1 text-[0.9375rem] font-medium">{treat.name}<span className="block text-[0.8125rem] font-normal text-text-muted">{treat.cost} coins{short > 0 ? `, ${short} to go` : ""}</span></span>
      <Button type="button" size="sm" className="h-11" variant={short > 0 ? "surface" : "primary"} disabled={pending || short > 0} aria-label={`Take ${treat.name}`} onClick={() => void act(`/api/rewards/${treat.id}`, "POST", { claimId }, () => { setClaimId(newId()); navigator.vibrate?.(12); }, "Not enough coins yet.")}>Take it</Button>
      <ActButton icon="delete" url={`/api/rewards/${treat.id}`} method="DELETE" ask={`Delete “${treat.name}”? It stops being offered; past claims stay.`} aria-label={`Delete ${treat.name}`}>Delete</ActButton>
      <FormError error={error} />
    </li>
  );
}

/** Ill or away: every habit rests until the day you pick. */
export function RestAll({ today, latest }: { today: string; latest: string }) {
  const { act, error, pending } = useAct();
  const [until, setUntil] = useState(today), [said, setSaid] = useState("");
  const send = (rest: boolean) => void act("/api/habits/rest", "POST", { from: today, to: rest ? until : latest, rest }, () => setSaid(rest ? "Your habits are resting. Enjoy it." : "Your habits are back on."), undefined, false);
  return (
    <div className="pb-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-40 text-xs text-text-secondary">Rest every habit until<input type="date" min={today} max={latest} value={until} onChange={(e) => setUntil(e.target.value)} className={INPUT_CLASS} /></label>
        <Button type="button" size="sm" className="h-11" disabled={pending || !until} onClick={() => send(true)}>Rest</Button>
        <Button type="button" size="sm" variant="ghost" className="h-11" disabled={pending} onClick={() => send(false)}>Stop resting</Button>
      </div>
      <FormError error={error} />
      {said ? <p role="status" className="mt-2 text-sm text-good">{said}</p> : null}
    </div>
  );
}
