"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";

/** What can be done with a saved recording. */
export function useVoiceItem(id: string) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);

  async function call(path: string, method: string, body?: unknown) {
    const res = await jsonRequest(`/api/voice-notes/${id}${path}`, method, body);
    if (!res.ok) { setMsg(res.body?.error ?? "That didn't work."); return false; }
    setMsg(null); router.refresh(); return true;
  }

  return {
    msg,
    makeIdea: () => call("/promote", "POST"),
    addToJournal: () => call("/journal", "POST"),
    remove: () => call("", "DELETE"),
    /** True once it has saved. */
    save: (f: FormData) => call("", "PATCH", { title: String(f.get("title")).trim() || null, note: String(f.get("note")).trim() || null, tags: String(f.get("tags")) }),
  };
}
