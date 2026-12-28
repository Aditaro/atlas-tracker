"use client";

import { useCallback, useEffect, useState } from "react";
import { TOAST_EVENT, type Toast } from "@/lib/api-client";

/** The newest thing that was said, until it is cleared. */
export function useToast() {
  const [now, setNow] = useState<Toast | null>(null);
  useEffect(() => {
    const show = (e: Event) => setNow((e as CustomEvent<Toast>).detail);
    window.addEventListener(TOAST_EVENT, show);
    return () => window.removeEventListener(TOAST_EVENT, show);
  }, []);
  return { now, clear: useCallback(() => setNow(null), []) };
}
