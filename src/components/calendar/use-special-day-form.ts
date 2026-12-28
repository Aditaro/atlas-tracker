"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { isValidDateString } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { checkSpecialDay, fromDateBox, toDateBox } from "@/lib/special-days";

export type SpecialDay = { id: string; kind: string; name: string; month: number; day: number; year: number | null };

/** Adding a birthday or anniversary, or changing `initial`. */
export function useSpecialDayForm(today: string, initial?: SpecialDay) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const [id, setId] = useState(() => initial?.id ?? newId());
  const [kind, setKind] = useState(initial?.kind ?? "birthday");
  const [name, setName] = useState(initial?.name ?? "");
  const [date, setDate] = useState(() => (initial ? toDateBox(initial, today) : ""));
  const [noYear, setNoYear] = useState(initial?.year === null);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidDateString(date)) return setProblem("Pick the date");
    const checked = checkSpecialDay({ id, kind, name, ...fromDateBox(date, !noYear) }, today);
    if ("error" in checked) return setProblem(checked.error);
    setProblem(null);
    if (initial) void act(`/api/special-days/${id}`, "PATCH", checked.data, () => router.push("/calendar/special"));
    else void act("/api/special-days", "POST", checked.data, () => { setId(newId()); setName(""); setDate(""); setNoYear(false); });
  }

  return { kind, setKind, name, setName, date, setDate, noYear, setNoYear, error: problem ?? error, pending, submit };
}
