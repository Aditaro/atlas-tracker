"use client";

import { useState } from "react";

/** Tick ingredients off while cooking. Nothing is saved. */
export function IngredientChecklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<number[]>([]);

  return (
    <ul className="space-y-1">
      {items.map((item, index) => {
        const checked = done.includes(index);
        return (
          <li key={index}>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => setDone(checked ? done.filter((i) => i !== index) : [...done, index])}
                className="size-5 shrink-0"
              />
              <span className={checked ? "text-text-muted line-through" : ""}>{item}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
