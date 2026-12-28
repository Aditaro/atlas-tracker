"use client";

import { useId, useState } from "react";
import { useExercisePicker } from "@/components/fitness/use-exercise-picker";

const SHOWN = 6;

/** An exercise's name, with suggestions as you type. Anything you type is fine, whether or not it is on the list. */
export function ExerciseField({ label, value, onChange, className }: { label: string; value: string; onChange: (name: string) => void; className: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const { setSearch, rows } = useExercisePicker(open);
  const shown = open && value.trim().length > 1 ? rows.filter((r) => r.name.toLowerCase() !== value.trim().toLowerCase()).slice(0, SHOWN) : [];

  function type(name: string) { onChange(name); setSearch(name); setAt(-1); setOpen(true); }
  function pick(name: string) { onChange(name); setOpen(false); setAt(-1); }
  function key(e: React.KeyboardEvent) {
    if (e.key === "Enter") e.preventDefault(); // it picks, and never saves the form around it
    if (!shown.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt((n) => (n + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length); }
    else if (e.key === "Enter" && shown[at]) pick(shown[at].name);
    else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div className="relative min-w-0 flex-1">
      <input role="combobox" aria-label={label} aria-expanded={shown.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={shown[at] ? `${id}-${at}` : undefined} autoComplete="off"
        maxLength={200} value={value} placeholder="Bench press" className={`${className} w-full px-3`} onChange={(e) => type(e.target.value)} onKeyDown={key} onBlur={() => setOpen(false)} />
      <ul id={id} role="listbox" aria-label="Exercises" hidden={!shown.length} className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border-strong bg-surface-2 shadow-lg">
        {/* Pressing one must not take the focus first, or the list closes before the tap lands. */}
        {shown.map((r, i) => (
          <li key={r.id} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(r.name)} className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-sm ${i === at ? "bg-surface" : ""}`}>
            <span className="min-w-0 truncate">{r.name}</span><span className="shrink-0 text-xs text-text-muted capitalize">{r.targetMuscle}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
