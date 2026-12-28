"use client";

import { useEffect, useState } from "react";
import { quietRequest } from "@/lib/api-client";

/** The muscles in what you are writing, half a second after you stop. Offline it just stays quiet. */
export function useMuscles(text: string): string[] {
  const [muscles, setMuscles] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const r = text.trim() ? await quietRequest("/api/fitness/muscles", "POST", { text: text.slice(0, 4000) }) : null;
      if (current && (!r || r.ok)) setMuscles(r?.body?.muscles ?? []);
    }, 500);
    return () => { current = false; clearTimeout(timer); };
  }, [text]);
  return muscles;
}
