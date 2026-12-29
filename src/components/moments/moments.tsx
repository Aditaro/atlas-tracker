"use client";

import dynamic from "next/dynamic";
import { useMoments } from "@/components/moments/use-moments";

/** Fetched when the first one plays, so no page carries it. */
const MomentScreen = dynamic(() => import("@/components/moments/moment-screen"), { ssr: false });

/** Lives in the shell, so a moment can come on any page. */
export function Moments({ userId }: { userId: string }) {
  const { now, more, next } = useMoments(userId);
  return now ? <MomentScreen key={now.key} moment={now} more={more} onClose={next} /> : null;
}
