"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";
import { REMINDER_TARGETS, type TargetKind } from "@/lib/reminders";

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 0];

/** Adding a reminder to one habit, goal or other thing. */
export function useRemindMe(kind: TargetKind, targetId: string) {
  const { act, error, pending } = useAct();
  const [time, setTime] = useState("18:00"), [days, setDays] = useState(EVERY_DAY);
  const [id, setId] = useState(newId); // kept until it saves, so a retry can't store it twice
  // A habit has its own days, and a task its own date.
  const pickDays = kind !== "habit" && kind !== "task";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void act("/api/reminders", "POST", { id, kind, [REMINDER_TARGETS[kind]]: targetId, timeOfDay: time, ...(pickDays ? { weekdays: days } : {}) }, () => setId(newId()));
  }

  return { time, setTime, days, setDays, pickDays, error, pending, submit };
}
