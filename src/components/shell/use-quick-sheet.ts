"use client";

import { useCallback, useEffect, useState } from "react";
import { jsonRequest, quietRequest, SAVED_EVENT } from "@/lib/api-client";
import type { Quick } from "@/lib/queries/quick";

/** What the sheet behind the plus shows. Reads it again after anything saves. */
export function useQuickSheet() {
  const [data, setData] = useState<Quick | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const r = await jsonRequest("/api/quick", "GET");
    // What you chose to hide is only ever changed here, so a slower reply can't undo a newer tick.
    if (r.ok) setData((now) => ({ ...(r.body as Quick), ...(now ? { hidden: now.hidden } : {}) }));
    setFailed(!r.ok);
  }, []);
  useEffect(() => {
    const first = setTimeout(load); // after the sheet is up, so opening it never waits
    window.addEventListener(SAVED_EVENT, load);
    return () => { clearTimeout(first); window.removeEventListener(SAVED_EVENT, load); };
  }, [load]);

  async function setHidden(hidden: string[]) {
    if (!data) return;
    const before = data.hidden;
    setData({ ...data, hidden });
    if (!(await quietRequest("/api/quick", "PUT", { hidden })).ok) setData((now) => now && { ...now, hidden: before });
  }

  return { data, failed, load, setHidden };
}
