"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { newId } from "@/lib/ids";

const INPUT = "mt-1 h-11 w-full rounded-lg border border-border bg-surface-2 px-3 text-sm text-text";

export function AddSpecialDay() {
  const router = useRouter();
  const [kind, setKind] = useState("birthday");
  const [name, setName] = useState("");
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);
  const [year, setYear] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault();
      const res = await fetch("/api/special-days", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: newId(), kind, name, month, day, year: year ? Number(year) : null }) }).catch(() => null);
      if (res?.ok) { setName(""); setYear(""); setError(null); router.refresh(); }
      else setError(res?.status === 409 ? "You already have one with that name." : "Check the date and try again.");
    }}>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">Type<select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}><option value="birthday">Birthday</option><option value="anniversary">Anniversary</option></select></label>
        <label className="text-sm">Name<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} /></label>
        <label className="text-sm">Month<input type="number" min={1} max={12} className={INPUT} value={month} onChange={(e) => setMonth(Number(e.target.value))} required /></label>
        <label className="text-sm">Day<input type="number" min={1} max={31} className={INPUT} value={day} onChange={(e) => setDay(Number(e.target.value))} required /></label>
        <label className="col-span-2 text-sm">Year <span className="text-text-muted">(optional, shows the age)</span><input type="number" min={1900} max={2200} className={INPUT} value={year} onChange={(e) => setYear(e.target.value)} /></label>
      </div>
      {error ? <p role="alert" className="text-sm text-critical">{error}</p> : null}
      <Button type="submit" variant="primary" size="sm">Add</Button>
    </form>
  );
}

export function DeleteSpecialDay({ id, name }: { id: string; name: string }) {
  return <ActButton url={`/api/special-days/${id}`} method="DELETE" ask={`Remove ${name}?`} aria-label={`Delete ${name}`}>Delete</ActButton>;
}
