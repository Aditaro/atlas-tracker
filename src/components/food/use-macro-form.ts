"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import type { DateString } from "@/lib/dates";
import type { TypedDay } from "@/lib/nutrition/macros";
import type { MacroGoal } from "@/lib/queries/nutrition";

export const GOALS: MacroGoal[] = ["kcal", "proteinG", "carbsG", "fatG"];

type Draft = Record<MacroGoal, string>;

const toDraft = (day: TypedDay | null | undefined): Draft => ({
  kcal: day?.kcal == null ? "" : String(day.kcal),
  proteinG: day?.proteinG == null ? "" : String(day.proteinG),
  carbsG: day?.carbsG == null ? "" : String(day.carbsG),
  fatG: day?.fatG == null ? "" : String(day.fatG),
});

/** A day's totals as typed, for whichever of the two days is picked. */
export function useMacroForm(today: DateString, initial: Record<DateString, TypedDay | null>) {
  const { act, error, pending } = useAct();
  const queryClient = useQueryClient();
  // The day's food list keeps its own copy of the totals.
  const refreshDay = () => queryClient.invalidateQueries({ queryKey: ["food", "day"] });
  const [date, setDate] = useState<DateString>(today);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial[today]));

  const filled = GOALS.filter((field) => draft[field].trim() !== "");
  const badNumber = filled.some((field) => !Number.isFinite(Number(draft[field])));
  const typed = initial[date] != null;

  const setField = (field: MacroGoal, value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));

  function pick(next: DateString) {
    setDate(next);
    setDraft(toDraft(initial[next]));
  }

  function save() {
    const figures = Object.fromEntries(
      GOALS.map((field) => [field, draft[field].trim() === "" ? null : Number(draft[field])]),
    );
    void act("/api/food/day", "PUT", { date, ...figures }, refreshDay);
  }

  function clear() {
    void act("/api/food/day", "DELETE", { date }, () => { setDraft(toDraft(null)); void refreshDay(); });
  }

  return { date, pick, draft, setField, badNumber, canSave: filled.length > 0 && !badNumber, typed, save, clear, error, pending };
}
