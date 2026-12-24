"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

type Kind = "habit" | "daily" | "task";

export function useAddReminder() {
  const { act, error, pending } = useAct();
  const [kind, setKind] = useState<Kind>("habit");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [time, setTime] = useState("20:00");
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void act("/api/reminders", "POST", { id: newId(), kind, timeOfDay: time, ...(kind === "daily" ? { title, weekdays: days } : kind === "habit" ? { habitId: target } : { taskId: target }) }, () => { setTitle(""); setTarget(""); });
  }

  return {
    kind, chooseKind: (k: Kind) => { setKind(k); setTarget(""); },
    title, setTitle, target, setTarget, time, setTime, days, setDays,
    error, disabled: pending || (kind === "daily" ? !days.length : !target), submit,
  };
}
