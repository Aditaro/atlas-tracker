"use client";

import { useState } from "react";
import { quietRequest } from "@/lib/api-client";

/** Clearing the phone. Nothing is sent until RESET has been typed. */
export function useReset() {
  const [typed, setTyped] = useState("");
  const [wipe, setWipe] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const confirmed = typed.trim().toUpperCase() === "RESET";

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmed) return;
    setState("working"); setError(null);
    const res = await quietRequest(wipe ? "/__device/reset/wipe" : "/__device/reset", "POST");
    if (!res.ok) { setState("idle"); return setError("That didn't work, and nothing was cleared. Try again."); }
    setState("done");
    setTimeout(() => { location.href = "atlas://reset"; }, 800);
  }

  return { typed, setTyped, wipe, setWipe, state, error, confirmed, reset, clear: () => { setTyped(""); setWipe(false); } };
}
