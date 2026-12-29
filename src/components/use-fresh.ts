"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SAVED_EVENT } from "@/lib/api-client";
import { todayLocal } from "@/lib/dates";

/** Keeps Home honest: anything saved elsewhere makes its copy of today's habits out of date, and midnight brings a new day. */
export function useFresh() {
  const queryClient = useQueryClient(), router = useRouter();
  useEffect(() => {
    // Marked, not fetched: Home asks again the next time it opens.
    const saved = () => void queryClient.invalidateQueries({ queryKey: ["habits", "today"], refetchType: "none" });
    let day = todayLocal();
    const check = () => {
      if (document.hidden || todayLocal() === day) return;
      day = todayLocal();
      router.refresh();
    };
    const timer = setInterval(check, 30_000);
    window.addEventListener(SAVED_EVENT, saved);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); window.removeEventListener(SAVED_EVENT, saved); document.removeEventListener("visibilitychange", check); };
  }, [queryClient, router]);
}
