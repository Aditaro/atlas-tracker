"use client";

import { ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { ExerciseField } from "@/components/fitness/exercise-field";
import { Button } from "@/components/ui/button";
import { rowsOf, weightShown, weightTyped, withRows, type OneSet, type RoutineLine } from "@/lib/fitness/routine-text";

const FIELD = "h-12 min-w-0 rounded-lg border border-border bg-surface-2 text-text";
const ICON = "press grid h-12 w-10 shrink-0 place-items-center rounded-lg text-text-muted";

/** One exercise and its sets, a row for each. Add set copies the last one, so doing the same again is one tap. */
export function ExerciseCard<T extends RoutineLine>({ line, at, onChange, onRemove, onMoveUp }: { line: T; at: number; onChange: (line: T) => void; onRemove: () => void; onMoveUp?: () => void }) {
  const what = line.name.trim() || `exercise ${at + 1}`, rows = rowsOf(line), first = rows[0];
  const setRows = (next: OneSet[]) => onChange(withRows(line, next));
  const edit = (n: number, patch: Partial<OneSet>) => setRows(rows.map((r, i) => (i === n ? { ...r, ...patch } : r)));
  // Only when the first alone was changed, so sets that differ on purpose are never overwritten.
  const firstDiffers = line.more?.length === 1 && line.sets === 1 && line.more[0].sets > 1;

  return (
    <li className="space-y-2 rounded-2xl border border-border-strong bg-surface p-3">
      <div className="flex items-center gap-1">
        <ExerciseField label={`Exercise ${at + 1}`} value={line.name} onChange={(name) => onChange({ ...line, name })} className={`${FIELD} text-base font-medium`} />
        {onMoveUp ? <button type="button" aria-label={`Move ${what} up`} onClick={onMoveUp} className={ICON}><ArrowUp className="size-4" /></button> : null}
        <button type="button" aria-label={`Remove ${what}`} onClick={onRemove} className={ICON}><X className="size-4" /></button>
      </div>
      {!first ? <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => onChange({ ...line, sets: 3, reps: 8 })}>Add sets and reps</Button> : (
        <>
          <ol aria-label={`Sets of ${what}`} className="space-y-2">
            {rows.map((r, n) => {
              const unit = r.lb ? "lb" : "kg", count = r.timed ? "Seconds" : "Reps";
              return (
                <li key={n} className="pop-in flex items-center gap-1.5 text-xs text-text-muted">
                  <span data-numeric aria-hidden className="w-5 shrink-0 text-center text-sm">{n + 1}</span>
                  <NumberBox label={`Weight in ${unit}, set ${n + 1} of ${what}`} value={weightShown(r)} decimal onChange={(kg) => edit(n, { kg: weightTyped(kg, r.lb) })} />
                  <span aria-hidden className="w-4 shrink-0">{unit}</span>
                  <NumberBox label={`${count}, set ${n + 1} of ${what}`} value={r.reps} onChange={(reps) => edit(n, { reps: reps || null })} />
                  <span aria-hidden className="w-7 shrink-0">{r.timed ? "sec" : "reps"}</span>
                  {rows.length > 1 ? <button type="button" aria-label={`Remove set ${n + 1} of ${what}`} onClick={() => setRows(rows.filter((_, i) => i !== n))} className={ICON}><X className="size-4" /></button> : <span className="w-10 shrink-0" />}
                </li>
              );
            })}
          </ol>
          <Button type="button" size="lg" className="w-full" aria-label={`Add a set of ${what}`} onClick={() => setRows([...rows, rows[rows.length - 1]])}><Plus className="size-5" aria-hidden />Add set</Button>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <Button type="button" variant="ghost" size="sm" className="h-11 font-normal" aria-label={`Count ${first.timed ? "reps" : "seconds"} for ${what}`} onClick={() => setRows(rows.map((r) => ({ ...r, timed: !first.timed })))}>{first.timed ? "Count reps" : "Count seconds"}</Button>
            {firstDiffers ? <Button type="button" variant="ghost" size="sm" className="h-11" aria-label={`Make every set of ${what} like set 1`} onClick={() => setRows(rows.map(() => first))}>All like set 1</Button> : null}
          </div>
          {line.comment !== undefined ? <input aria-label={`Note on ${what}`} value={line.comment.replace(/^[\s,;:.]+/, "")} maxLength={300} placeholder="Note" onChange={(e) => onChange({ ...line, comment: e.target.value })} className={`${FIELD} w-full px-3 text-sm`} /> : null}
        </>
      )}
    </li>
  );
}

const parsed = (text: string) => (text === "" ? null : Number(text));

/** A number you can type halfway ("62.") without it being rewritten under you. Tapping it selects what's there, ready to type over. */
function NumberBox({ label, value, decimal, onChange }: { label: string; value: number | null; decimal?: boolean; onChange: (n: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  if (parsed(text) !== value) setText(value === null ? "" : String(value));
  return (
    <input aria-label={label} inputMode={decimal ? "decimal" : "numeric"} autoComplete="off" value={text} data-numeric onFocus={(e) => e.target.select()}
      onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); /* or a half-typed workout is saved */ }}
      onChange={(e) => {
        const next = e.target.value.replace(",", ".");
        if (!(decimal ? /^\d{0,4}(\.\d{0,3})?$/ : /^\d{0,4}$/).test(next) || next === ".") return;
        setText(next); onChange(parsed(next));
      }} className={`${FIELD} w-full flex-1 px-1 text-center text-lg font-medium`} />
  );
}
