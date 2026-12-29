"use client";

import { useState } from "react";

/** Tick ingredients off while cooking. Nothing is saved. */
export function IngredientChecklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<number[]>([]);

  return (
    <ul>
      {items.map((item, index) => {
        const checked = done.includes(index);
        return (
          <li key={index}>
            <label className="flex items-center gap-3 text-base">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => setDone(checked ? done.filter((i) => i !== index) : [...done, index])}
                className="size-5 shrink-0"
              />
              <span data-done={checked} className={`cut min-w-0 break-words ${checked ? "text-text-muted" : ""}`}>{item}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
