"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const STATUSES = [["active", "Active"], ["paused", "Paused"], ["achieved", "Achieved"], ["abandoned", "Abandoned"]] as const;

/** Lifecycle controls. Changing status never touches the records the goal measures. */
export function GoalActions({ id, title, status }: { id: string; title: string; status: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function call(method: string, body?: unknown) {
    const res = await fetch(`/api/goals/${id}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    if (res?.ok) { setError(null); router.refresh(); } else setError("That didn't save. Try again.");
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <select aria-label={`Status of ${title}`} value={status} onChange={(e) => void call("PATCH", { status: e.target.value })} className="h-9 rounded-lg border border-border bg-surface-2 px-2 text-sm">
        {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
      <Button type="button" size="sm" variant="ghost" onClick={() => { if (confirm(`Delete “${title}”? Its notes, check-ins and milestones go too; your records stay.`)) void call("DELETE"); }}>Delete</Button>
      {error ? <span role="alert" className="text-xs text-critical">{error}</span> : null}
    </div>
  );
}
