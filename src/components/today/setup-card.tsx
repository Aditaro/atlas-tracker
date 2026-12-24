"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import { useClientValue } from "@/components/ui/use-client-value";

const KEY = "atlas.guide.hidden";
const hidden = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

/** The way back into the guide, until it's finished or sent away. */
export function SetupCard({ done, total, next }: { done: number; total: number; next: string | null }) {
  const [closed, setClosed] = useState(false);
  const was = useClientValue(hidden, true);
  if (!next || was || closed) return null;
  return (
    <section aria-label="Setup guide" className="flex items-center gap-1 rounded-card border border-border bg-surface pr-1">
      <Link href="/guide" className="press min-w-0 flex-1 rounded-card px-4 py-3">
        <span className="block text-sm font-medium">Next: {next}</span>
        <span data-numeric className="block text-xs text-text-muted">Setup guide, {done} of {total} done</span>
      </Link>
      <button type="button" aria-label="Hide the setup guide" onClick={() => { try { localStorage.setItem(KEY, "1"); } catch { /* it will simply show again */ } setClosed(true); }} className="grid size-11 shrink-0 place-items-center text-text-muted hover:text-text"><X className="size-4" /></button>
    </section>
  );
}
