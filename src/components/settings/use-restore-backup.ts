"use client";

import { useState } from "react";
import { quietRequest } from "@/lib/api-client";
import { LOCALE } from "@/lib/dates";

/** Sends the file to the phone to be checked, then has it swapped in and Atlas started again. */
export function useRestoreBackup() {
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [msg, setMsg] = useState<string | null>(null);

  async function restore(file: File) {
    setState("working"); setMsg(null);
    const res = await quietRequest("/__device/restore", "POST", file);
    if (!res.ok) { setState("idle"); return setMsg(res.body?.error ?? "That didn't work, and nothing was changed. Try again."); }
    const go = await quietRequest("/__device/restore/confirm", "POST");
    if (!go.ok) { setState("idle"); return setMsg("That didn't work, and nothing was changed. Try again."); }
    setState("done"); setMsg(`${res.body.rows.toLocaleString(LOCALE)} records checked. Starting Atlas again…`);
    setTimeout(() => { location.href = "atlas://restart"; }, 1200);
  }

  return { state, msg, restore };
}
