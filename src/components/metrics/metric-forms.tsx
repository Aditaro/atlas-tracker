"use client";

import { useRef, useState } from "react";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { FormError, INPUT_CLASS as INPUT, useAct } from "@/components/ui/form";
import { newId } from "@/lib/ids";
import { parseMetricCSV, type MetricParse } from "@/lib/metrics-shared";

const PRESETS = [
  { label: "Weight kg", name: "Weight", unit: "kg", direction: "down" },
  { label: "Sleep hours", name: "Sleep", unit: "hours", direction: "up" },
  { label: "Resting heart rate bpm", name: "Resting heart rate", unit: "bpm", direction: "down" },
  { label: "Waist cm", name: "Waist", unit: "cm", direction: "down" },
  { label: "Mood out of 10", name: "Mood", unit: "out of 10", direction: "up" },
  { label: "Screen time hours", name: "Screen time", unit: "hours", direction: "down" },
] as const;

const TAKEN = "You already track something with that name.";

function BetterWhen({ value, onChange }: { value: "up" | "down"; onChange: (v: "up" | "down") => void }) {
  return (
    <label className="block text-sm">Better when
      <select className={INPUT} value={value} onChange={(e) => onChange(e.target.value as "up" | "down")}>
        <option value="up">It goes up</option>
        <option value="down">It goes down</option>
      </select>
    </label>
  );
}

export function NewSeriesForm({ existing }: { existing: string[] }) {
  const { act, error, pending } = useAct();
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [direction, setDirection] = useState<"up" | "down">("up");
  // One id per attempt: a retry after a dropped connection sends the same id, so the server can't store it twice.
  const draftId = useRef(newId());
  const create = (body: { name: string; unit: string; direction: "up" | "down" }) =>
    act("/api/metrics", "POST", { id: draftId.current, ...body }, () => {
      draftId.current = newId();
      setName(""); setUnit(""); setDirection("up");
    }, TAKEN);
  const taken = new Set(existing.map((n) => n.toLowerCase()));
  const shown = PRESETS.filter((p) => !taken.has(p.name.toLowerCase()));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void create({ name, unit, direction }); }}>
      {shown.length ? (
        <div className="flex flex-wrap gap-2">
          {shown.map((p) => (
            <Button key={p.label} type="button" variant="surface" className="rounded-full" disabled={pending} onClick={() => void create({ name: p.name, unit: p.unit, direction: p.direction })}>{p.label}</Button>
          ))}
        </div>
      ) : null}
      <label className="block text-sm">Name
        <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Something you measure" />
      </label>
      <label className="block text-sm">Unit
        <input className={INPUT} value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={20} placeholder="kg, hours…" />
      </label>
      <details className="text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-text-secondary">More options</summary>
        <div className="pb-1"><BetterWhen value={direction} onChange={setDirection} /></div>
      </details>
      <FormError error={error} />
      <Button type="submit" variant="primary" disabled={pending}>Add measure</Button>
    </form>
  );
}

/** One reading for any day, default today. Writing a date again replaces it. */
export function AddReading({ seriesId, today }: { seriesId: string; today: string }) {
  const { act, error, pending } = useAct();
  const [date, setDate] = useState(today);
  const [value, setValue] = useState("");
  const n = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(n);
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) void act(`/api/metrics/${seriesId}/points`, "POST", { points: [{ date, value: n }] }, () => setValue("")); }}>
      <label className="text-sm">Date<input type="date" max={today} className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      <label className="text-sm">Value<input inputMode="decimal" className={INPUT} value={value} onChange={(e) => setValue(e.target.value)} required /></label>
      <Button type="submit" variant="primary" disabled={pending}>Add</Button>
      <FormError error={error} />
    </form>
  );
}

/** A CSV of dated numbers. Days you already have are replaced. */
export function CsvImport({ seriesId }: { seriesId: string }) {
  const { act, error, pending } = useAct();
  const [csv, setCsv] = useState<{ name: string; parse: MetricParse } | null>(null);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) setCsv({ name: f.name, parse: parseMetricCSV(await f.text()) });
  }
  return (
    <div className="space-y-3">
      <label className="block text-sm">A CSV with a date and a value on each line
        <input type="file" accept=".csv,text/csv" className={INPUT + " py-2"} onChange={onFile} />
      </label>
      {csv ? (
        csv.parse.unrecognised ? <p className="text-sm text-critical">No dated numbers found in {csv.name}.</p> : (
          <div className="space-y-2 text-sm">
            <p>{csv.parse.points.length} readings in {csv.name}{csv.parse.skipped.length ? `, ${csv.parse.skipped.length} lines skipped (${csv.parse.skipped.slice(0, 5).map((s) => s.line).join(", ")}${csv.parse.skipped.length > 5 ? "…" : ""})` : ""}.</p>
            <Button type="button" variant="primary" size="sm" disabled={pending || csv.parse.points.length === 0} onClick={() => act(`/api/metrics/${seriesId}/points`, "POST", { points: csv.parse.points.slice(0, 5000) }, () => setCsv(null))}>Import</Button>
          </div>
        )
      ) : null}
      <FormError error={error} />
    </div>
  );
}

export function DeleteReading({ seriesId, date }: { seriesId: string; date: string }) {
  return <ActButton url={`/api/metrics/${seriesId}/points`} method="DELETE" body={{ date }} ask="Delete this reading?" aria-label={`Delete ${date}`}>Delete</ActButton>;
}

export function ArchiveSeries({ id, archived }: { id: string; archived: boolean }) {
  return <ActButton url={`/api/metrics/${id}`} method="PATCH" body={{ archived: !archived }}>{archived ? "Restore" : "Archive"}</ActButton>;
}

export function EditMeasure({ id, name, unit, direction }: { id: string; name: string; unit: string | null; direction: "up" | "down" }) {
  const { act, error, pending } = useAct();
  const [n, setN] = useState(name);
  const [u, setU] = useState(unit ?? "");
  const [d, setD] = useState(direction);
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(`/api/metrics/${id}`, "PATCH", { name: n, unit: u, direction: d }, undefined, TAKEN); }}>
      <label className="block text-sm">Name
        <input className={INPUT} value={n} onChange={(e) => setN(e.target.value)} required maxLength={60} />
      </label>
      <label className="block text-sm">Unit
        <input className={INPUT} value={u} onChange={(e) => setU(e.target.value)} maxLength={20} />
      </label>
      <BetterWhen value={d} onChange={setD} />
      <FormError error={error} />
      <Button type="submit" variant="primary" disabled={pending}>Save changes</Button>
    </form>
  );
}

