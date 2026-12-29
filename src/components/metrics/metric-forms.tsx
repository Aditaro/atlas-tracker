"use client";

import { useAddReading, useCsvImport, useEditMeasure, useNewSeries, type Direction } from "@/components/metrics/use-metric-forms";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { shortDate } from "@/lib/dates";
import { FormError, INPUT_CLASS } from "@/components/ui/form";
import { cn } from "@/lib/cn";

const INPUT = cn(INPUT_CLASS, "text-base");

const PRESETS = [
  { label: "Weight kg", name: "Weight", unit: "kg", direction: "down" },
  { label: "Sleep hours", name: "Sleep", unit: "hours", direction: "up" },
  { label: "Resting heart rate bpm", name: "Resting heart rate", unit: "bpm", direction: "down" },
  { label: "Waist cm", name: "Waist", unit: "cm", direction: "down" },
  { label: "Mood out of 10", name: "Mood", unit: "out of 10", direction: "up" },
  { label: "Screen time hours", name: "Screen time", unit: "hours", direction: "down" },
] as const;

function BetterWhen({ value, onChange }: { value: Direction; onChange: (v: Direction) => void }) {
  return (
    <label className="block text-sm">Better when
      <select className={INPUT} value={value} onChange={(e) => onChange(e.target.value as Direction)}>
        <option value="up">It goes up</option>
        <option value="down">It goes down</option>
      </select>
    </label>
  );
}

export function NewSeriesForm({ existing }: { existing: string[] }) {
  const { name, setName, unit, setUnit, direction, setDirection, create, submit, error, pending } = useNewSeries();
  const taken = new Set(existing.map((n) => n.toLowerCase()));
  const shown = PRESETS.filter((p) => !taken.has(p.name.toLowerCase()));
  return (
    <form className="space-y-3" onSubmit={submit}>
      {shown.length ? (
        <div className="flex flex-wrap gap-2">
          {shown.map((p) => (
            <Button key={p.label} type="button" variant="surface" className="rounded-full font-normal" disabled={pending} onClick={() => create({ name: p.name, unit: p.unit, direction: p.direction })}>{p.label}</Button>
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
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add measure"}</Button>
    </form>
  );
}

/** One reading for any day, default today. Writing a date again replaces it. */
export function AddReading({ seriesId, today }: { seriesId: string; today: string }) {
  const { date, setDate, value, setValue, submit, error, pending } = useAddReading(seriesId, today);
  return (
    <form className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 min-[23rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={submit}>
      <label className="col-span-full text-sm min-[23rem]:col-span-1">Date<input type="date" max={today} className={INPUT} value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      <label className="text-sm">Value<input inputMode="decimal" className={INPUT} value={value} onChange={(e) => setValue(e.target.value)} required /></label>
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add"}</Button>
      <div className="col-span-full empty:hidden"><FormError error={error} /></div>
    </form>
  );
}

/** A CSV of dated numbers. Days you already have are replaced. */
export function CsvImport({ seriesId }: { seriesId: string }) {
  const { csv, onFile, send, error, pending } = useCsvImport(seriesId);
  return (
    <div className="space-y-3">
      <label className="block text-sm">A CSV with a date and a value on each line
        <input type="file" accept=".csv,text/csv" className={INPUT + " py-2"} onChange={onFile} />
      </label>
      {csv ? (
        csv.parse.unrecognised ? <p className="text-sm text-critical">No dated numbers found in {csv.name}.</p> : (
          <div className="space-y-2 text-sm">
            <p>{csv.parse.points.length} readings in {csv.name}{csv.parse.skipped.length ? `, ${csv.parse.skipped.length} lines skipped (${csv.parse.skipped.slice(0, 5).map((s) => s.line).join(", ")}${csv.parse.skipped.length > 5 ? "…" : ""})` : ""}.</p>
            <Button type="button" variant="primary" size="sm" disabled={pending || csv.parse.points.length === 0} onClick={send}>{pending ? "Importing…" : "Import"}</Button>
          </div>
        )
      ) : null}
      <FormError error={error} />
    </div>
  );
}

export function DeleteReading({ seriesId, name, date }: { seriesId: string; name: string; date: string }) {
  return <ActButton icon="delete" url={`/api/metrics/${seriesId}/points`} method="DELETE" body={{ date }} ask={`Delete “${name} on ${shortDate(date)}”?`} aria-label={`Delete ${name} reading from ${date}`}>Delete</ActButton>;
}

export function ArchiveSeries({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  return <ActButton icon={archived ? "restore" : "archive"} url={`/api/metrics/${id}`} method="PATCH" body={{ archived: !archived }} aria-label={`${archived ? "Restore" : "Archive"} ${name}`}>{archived ? "Restore" : "Archive"}</ActButton>;
}

export function EditMeasure({ id, name, unit, direction }: { id: string; name: string; unit: string | null; direction: Direction }) {
  const form = useEditMeasure(id, { name, unit, direction });
  return (
    <form className="space-y-3" onSubmit={form.submit}>
      <label className="block text-sm">Name
        <input className={INPUT} value={form.name} onChange={(e) => form.setName(e.target.value)} required maxLength={60} />
      </label>
      <label className="block text-sm">Unit
        <input className={INPUT} value={form.unit} onChange={(e) => form.setUnit(e.target.value)} maxLength={20} />
      </label>
      <BetterWhen value={form.direction} onChange={form.setDirection} />
      <FormError error={form.error} />
      <Button type="submit" variant="primary" disabled={form.pending}>{form.pending ? "Saving…" : "Save changes"}</Button>
    </form>
  );
}
