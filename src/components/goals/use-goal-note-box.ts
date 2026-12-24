"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

export function useGoalNoteBox(goalId: string, today: string) {
  const { act, error, pending } = useAct();
  const [body, setBody] = useState("");
  const [id, setId] = useState(newId); // kept until it saves, so a double tap writes once
  function submit(event: React.FormEvent) {
    event.preventDefault();
    void act(`/api/goals/${goalId}/notes`, "POST", { id, date: today, body }, () => { setBody(""); setId(newId()); });
  }
  return { body, setBody, error, pending, submit };
}
