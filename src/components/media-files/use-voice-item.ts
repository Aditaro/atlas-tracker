"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { jsonRequest } from "@/lib/api-client";

/** What can be done with a saved recording. */
export function useVoiceItem(id: string) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  async function call(path: string, method: string, body?: unknown, said?: string) {
    if (inFlight.current) return false;
    inFlight.current = true; setPending(true);
    const res = await jsonRequest(`/api/voice-notes/${id}${path}`, method, body, said);
    inFlight.current = false; setPending(false);
    if (!res.ok) { setMsg(res.body?.error ?? "That didn't work."); return false; }
    setMsg(null); router.refresh(); return true;
  }

  return {
    msg, pending,
    makeIdea: () => call("/promote", "POST", undefined, "Kept as an idea"),
    addToJournal: () => call("/journal", "POST", undefined, "Added to your journal"),
    remove: () => call("", "DELETE"),
    /** True once it has saved. */
    save: (f: FormData) => call("", "PATCH", { title: String(f.get("title")).trim() || null, note: String(f.get("note")).trim() || null, tags: String(f.get("tags")) }),
  };
}
