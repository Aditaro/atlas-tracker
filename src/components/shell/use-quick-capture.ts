"use client";

import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

/** What a captured line can become. */
export const CAPTURE_KINDS = [
  { label: "Task", url: "/api/tasks", body: (text: string, today: string) => ({ title: text.slice(0, 200), scheduledFor: today }) },
  { label: "Idea", url: "/api/ideas", body: (text: string) => ({ title: text.slice(0, 200), body: text.length > 200 ? text : null }) },
  { label: "Note", url: "/api/notes", body: (text: string) => ({ title: text.split("\n")[0].slice(0, 160), bodyMd: text }) },
];

export function useQuickCapture(today: string) {
  const { act, error, pending } = useAct();
  const [text, setText] = useState(""), [saved, setSaved] = useState("");
  const [id, setId] = useState(newId); // kept until it saves, so a retry can't store it twice

  return {
    text, saved, error, disabled: pending || !text.trim(),
    type: (value: string) => { setText(value); setSaved(""); },
    capture: (k: (typeof CAPTURE_KINDS)[number]) => void act(k.url, "POST", { id, ...k.body(text.trim(), today) }, () => { setText(""); setId(newId()); setSaved(`Saved as ${k.label === "Idea" ? "an" : "a"} ${k.label.toLowerCase()}`); }, undefined, false),
  };
}
